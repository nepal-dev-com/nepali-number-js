import { spawnSync } from "node:child_process"
import { appendFileSync } from "node:fs"

// The next version, the changelog ranges and the section's shape are decided in ADR-0021.
const BUMPS = ["patch", "minor", "major"]
const RELEASE_COMMIT_PREFIX = "chore(release):"
const LOG_FORMAT = "--format=%h%x09%s"

type Version = [number, number, number]

/** What a release run will tag, and where its changelog ranges start. */
export interface ReleasePlan {
  version: string
  tag: string
  previousTag: string
  cumulativeTag: string
}

/** Everything one changelog section is written from. */
export interface SectionInput {
  repository: string
  date: string
  plan: ReleasePlan
  notes: string
  cumulativeCommits: string[]
  previousCommits: string[]
}

/** A planned release, read from a checkout. */
export interface PlannedRelease {
  plan: ReleasePlan
  sha: string
  section: string
  summary: string
}

/** A value, or the reason there is none. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

const parseTag = (tag: string): Version | undefined => {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag)

  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined
}

const tagOf = ([major, minor, patch]: Version): string => `v${major}.${minor}.${patch}`

const compareVersions = (a: Version, b: Version): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/**
 * Works out the next version and the tags its changelog ranges start at.
 *
 * @param mergedTags - The tags the released branch contains.
 * @param existingTags - Every tag in the repository.
 * @param bump - `patch`, `minor` or `major`.
 * @returns The plan, or an error for an unknown bump, no release tag, or a tag that already exists.
 * @example
 * planRelease(["v2.1.0", "v2.1.2"], ["v2.1.0", "v2.1.2"], "minor")
 * // { ok: true, value: { version: "2.2.0", tag: "v2.2.0", previousTag: "v2.1.2", cumulativeTag: "v2.1.0" } }
 */
export const planRelease = (mergedTags: string[], existingTags: string[], bump: string): Result<ReleasePlan> => {
  if (!BUMPS.includes(bump)) {
    return fail(`The bump must be patch, minor or major; got "${bump}".`)
  }

  const released = mergedTags
    .map(parseTag)
    .filter((version) => version !== undefined)
    .sort(compareVersions)
  const base = released.at(-1)

  if (!base) {
    return fail("The branch holds no vX.Y.Z tag to count from.")
  }

  const [major, minor, patch] = base
  const next: Version =
    bump === "major" ? [major + 1, 0, 0] : bump === "minor" ? [major, minor + 1, 0] : [major, minor, patch + 1]
  const tag = tagOf(next)

  if (existingTags.includes(tag)) {
    return fail(`The tag ${tag} already exists.`)
  }

  const previousTag = tagOf(base)
  const wanted = bump === "major" ? tagOf([major, 0, 0]) : bump === "minor" ? tagOf([major, minor, 0]) : previousTag
  const cumulativeTag = mergedTags.includes(wanted) ? wanted : previousTag

  return { ok: true, value: { version: tag.slice(1), tag, previousTag, cumulativeTag } }
}

/**
 * Turns `git log` lines of a short SHA, a tab and a subject into changelog lines.
 *
 * @param log - The output of `git log --no-merges --format=%h%x09%s`.
 * @returns One `subject (sha)` per commit, without earlier release commits; `[]` for an empty log.
 * @example
 * parseCommits("a1b2c3d\tfix: round half up") // ["fix: round half up (a1b2c3d)"]
 */
export const parseCommits = (log: string): string[] =>
  log
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([sha = "", subject = ""]) => sha !== "" && subject !== "" && !subject.startsWith(RELEASE_COMMIT_PREFIX))
    .map(([sha = "", ...subject]) => `${subject.join("\t")} (${sha})`)

/**
 * Writes one section of `CHANGELOG.md`, which is also the GitHub release's text.
 *
 * @param input - The repository, the date, the plan, the notes and the commits of both ranges.
 * @returns The section as Markdown, ending with a line break.
 * @example
 * renderSection({ repository: "octo/repo", date: "2027-01-15", plan, notes: "", cumulativeCommits, previousCommits })
 * // "## [2.2.0](https://github.com/octo/repo/compare/v2.1.0...v2.2.0) (2027-01-15)\n\n### Changes since v2.1.0\n…"
 */
export const renderSection = ({
  repository,
  date,
  plan,
  notes,
  cumulativeCommits,
  previousCommits,
}: SectionInput): string => {
  const list = (tag: string, commits: string[]): string =>
    [`### Changes since ${tag}`, "", ...commits.map((commit) => `- ${commit}`)].join("\n")
  const compare = `https://github.com/${repository}/compare/${plan.cumulativeTag}...${plan.tag}`
  const parts = [`## [${plan.version}](${compare}) (${date})`]

  if (notes.trim() !== "") {
    parts.push(notes.trim())
  }

  parts.push(list(plan.cumulativeTag, cumulativeCommits))

  if (plan.previousTag !== plan.cumulativeTag) {
    parts.push(list(plan.previousTag, previousCommits))
  }

  return `${parts.join("\n\n")}\n`
}

const git = (cwd: string, args: string[]): Result<string> => {
  const done = spawnSync("git", args, { cwd, encoding: "utf8" })

  return done.status === 0 ? { ok: true, value: done.stdout.trim() } : fail(`git ${args.join(" ")} failed.`)
}

const lines = (text: string): string[] => text.split("\n").filter((line) => line !== "")

/**
 * Plans a release from a checkout: the version, the commit, the changelog section and a summary.
 *
 * @param env - `BUMP`, `NOTES`, `PREVIEW` and `GITHUB_REPOSITORY`.
 * @param cwd - The checkout, with its history and tags.
 * @param today - The release date.
 * @returns The planned release, or an error when it cannot be planned or holds no commit.
 * @example
 * planFromRepository({ BUMP: "major", GITHUB_REPOSITORY: "octo/repo" }, ".", new Date())
 */
export const planFromRepository = (
  env: Record<string, string | undefined>,
  cwd: string,
  today: Date,
): Result<PlannedRelease> => {
  const bump = env["BUMP"] ?? ""
  const merged = git(cwd, ["tag", "--merged", "HEAD"])
  const existing = git(cwd, ["tag"])
  const head = git(cwd, ["rev-parse", "HEAD"])

  if (!merged.ok || !existing.ok || !head.ok) {
    return fail("The checkout's tags and commit could not be read.")
  }

  const planned = planRelease(lines(merged.value), lines(existing.value), bump)

  if (!planned.ok) {
    return planned
  }

  const plan = planned.value
  // A range that cannot be read holds nothing to release, and fails as an empty one does.
  const commitsSince = (tag: string): string[] => {
    const log = git(cwd, ["log", "--no-merges", LOG_FORMAT, `${tag}..HEAD`])

    return parseCommits(log.ok ? log.value : "")
  }
  const previousCommits = commitsSince(plan.previousTag)

  if (previousCommits.length === 0) {
    return fail(`There is no commit to release since ${plan.previousTag}.`)
  }

  const section = renderSection({
    repository: env["GITHUB_REPOSITORY"] ?? "",
    date: today.toISOString().slice(0, 10),
    plan,
    notes: env["NOTES"] ?? "",
    cumulativeCommits: commitsSince(plan.cumulativeTag),
    previousCommits,
  })
  const mode = env["PREVIEW"] === "false" ? "release" : "preview: nothing is written"
  const summary = [
    `## Release plan: ${plan.version}`,
    "",
    "| | |",
    "|---|---|",
    `| Mode | ${mode} |`,
    `| Bump | ${bump} |`,
    `| Tag | ${plan.tag} |`,
    `| Commit | ${head.value} |`,
    `| Cumulative range | ${plan.cumulativeTag}..HEAD |`,
    `| Since the previous tag | ${plan.previousTag}..HEAD |`,
    "",
    "The changelog section and the GitHub release's text:",
    "",
    "---",
    "",
    section,
  ].join("\n")

  return { ok: true, value: { plan, sha: head.value, section, summary } }
}

/**
 * Runs the plan for a workflow step: writes the step's outputs and the run summary.
 *
 * @param env - The step's environment, with `GITHUB_OUTPUT` and `GITHUB_STEP_SUMMARY`.
 * @param cwd - The checkout.
 * @param today - The release date.
 * @returns The exit code: `0` when the release is planned, `1` when it cannot be.
 * @example
 * process.exit(runReleasePlan(process.env, process.cwd(), new Date()))
 */
export const runReleasePlan = (env: Record<string, string | undefined>, cwd: string, today: Date): number => {
  const planned = planFromRepository(env, cwd, today)
  const summaryFile = env["GITHUB_STEP_SUMMARY"]
  const outputFile = env["GITHUB_OUTPUT"]

  if (!planned.ok) {
    console.error(planned.error)

    if (summaryFile) {
      appendFileSync(summaryFile, `## Release plan failed\n\n${planned.error}\n`)
    }

    return 1
  }

  const { plan, sha, section, summary } = planned.value

  console.log(summary)

  if (summaryFile) {
    appendFileSync(summaryFile, summary)
  }

  if (outputFile) {
    // The notes are free text: base64 keeps them on one line, so no delimiter can be forged.
    const encoded = Buffer.from(section, "utf8").toString("base64")
    appendFileSync(outputFile, `version=${plan.version}\ntag=${plan.tag}\nsha=${sha}\nsection_b64=${encoded}\n`)
  }

  return 0
}
