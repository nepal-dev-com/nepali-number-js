import { afterEach, describe, expect, spyOn, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  parseCommits,
  planFromRepository,
  planRelease,
  renderSection,
  runReleasePlan,
} from "../.github/scripts/release-plan"

// The next version, the changelog ranges and the section's shape are decided in ADR-0021.
const TODAY = new Date("2027-01-15T10:00:00Z")
const REPOSITORY = "octo/repo"

const roots: string[] = []

const git = (cwd: string, ...args: string[]): string => {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"]
  const done = spawnSync("git", [...identity, ...args], { cwd, encoding: "utf8" })

  if (done.status !== 0) {
    throw new Error(`git ${args.join(" ")}: ${done.stderr}`)
  }

  return done.stdout.trim()
}

const commit = (cwd: string, subject: string): string => {
  git(cwd, "commit", "--allow-empty", "-m", subject)

  return git(cwd, "rev-parse", "--short", "HEAD")
}

const makeRepository = (): string => {
  const root = mkdtempSync(join(tmpdir(), "release-plan-"))

  roots.push(root)
  git(root, "init", "--quiet", "--initial-branch=main")

  return root
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe("the next version (ADR-0021 decision 3)", () => {
  test("each bump from v1.0.3", () => {
    const tags = ["v1.0.2", "v1.0.3"]

    expect(planRelease(tags, tags, "patch")).toEqual({
      ok: true,
      value: { version: "1.0.4", tag: "v1.0.4", previousTag: "v1.0.3", cumulativeTag: "v1.0.3" },
    })
    expect(planRelease(tags, tags, "minor")).toEqual({
      ok: true,
      value: { version: "1.1.0", tag: "v1.1.0", previousTag: "v1.0.3", cumulativeTag: "v1.0.3" },
    })
    expect(planRelease(tags, tags, "major")).toEqual({
      ok: true,
      value: { version: "2.0.0", tag: "v2.0.0", previousTag: "v1.0.3", cumulativeTag: "v1.0.3" },
    })
  })

  test("each bump from v2.1.2 starts its cumulative range at the level's tag", () => {
    const tags = ["v2.0.0", "v2.0.1", "v2.1.0", "v2.1.1", "v2.1.2"]

    expect(planRelease(tags, tags, "patch")).toEqual({
      ok: true,
      value: { version: "2.1.3", tag: "v2.1.3", previousTag: "v2.1.2", cumulativeTag: "v2.1.2" },
    })
    expect(planRelease(tags, tags, "minor")).toEqual({
      ok: true,
      value: { version: "2.2.0", tag: "v2.2.0", previousTag: "v2.1.2", cumulativeTag: "v2.1.0" },
    })
    expect(planRelease(tags, tags, "major")).toEqual({
      ok: true,
      value: { version: "3.0.0", tag: "v3.0.0", previousTag: "v2.1.2", cumulativeTag: "v2.0.0" },
    })
  })

  test("the base is the highest version, not the last in the list", () => {
    const tags = ["v2.10.0", "v2.9.9", "v10.0.0", "v9.9.9"]

    expect(planRelease(tags, tags, "patch")).toMatchObject({ ok: true, value: { version: "10.0.1" } })
  })

  test("tags that are not vX.Y.Z are ignored", () => {
    const tags = ["v1.0.3", "v2.0.0-beta.1", "2.0.0", "latest", "v3"]

    expect(planRelease(tags, tags, "patch")).toMatchObject({ ok: true, value: { version: "1.0.4" } })
  })

  test("no release tag is an error", () => {
    expect(planRelease([], [], "patch")).toEqual({ ok: false, error: "The branch holds no vX.Y.Z tag to count from." })
    expect(planRelease(["latest"], ["latest"], "major")).toMatchObject({ ok: false })
  })

  test("a tag that already exists outside the branch is an error", () => {
    expect(planRelease(["v1.0.3"], ["v1.0.3", "v2.0.0"], "major")).toEqual({
      ok: false,
      error: "The tag v2.0.0 already exists.",
    })
  })

  test("an unknown bump is an error", () => {
    expect(planRelease(["v1.0.3"], ["v1.0.3"], "huge")).toEqual({
      ok: false,
      error: 'The bump must be patch, minor or major; got "huge".',
    })
    expect(planRelease(["v1.0.3"], ["v1.0.3"], "")).toMatchObject({ ok: false })
  })
})

describe("the commit list (ADR-0021 decision 4)", () => {
  test("each line becomes a subject and its short SHA", () => {
    expect(parseCommits("a1b2c3d\tfeat: add a weights table\nd4e5f6a\tfix: round half up")).toEqual([
      "feat: add a weights table (a1b2c3d)",
      "fix: round half up (d4e5f6a)",
    ])
  })

  test("earlier release commits are left out", () => {
    expect(parseCommits("a1b2c3d\tchore(release): 2.1.0\nd4e5f6a\tchore: tidy")).toEqual(["chore: tidy (d4e5f6a)"])
  })

  test("a tab inside a subject is kept", () => {
    expect(parseCommits("a1b2c3d\tfix: a\tb")).toEqual(["fix: a\tb (a1b2c3d)"])
  })

  test("an empty log gives no commit", () => {
    expect(parseCommits("")).toEqual([])
    expect(parseCommits("\n\n")).toEqual([])
  })
})

describe("the changelog section (ADR-0021 decision 4)", () => {
  const plan = { version: "2.2.0", tag: "v2.2.0", previousTag: "v2.1.2", cumulativeTag: "v2.1.0" }

  test("notes, the cumulative list, then the list since the previous tag", () => {
    const section = renderSection({
      repository: REPOSITORY,
      date: "2027-01-15",
      plan,
      notes: "  Adds a weights table.\n",
      cumulativeCommits: ["feat: add a weights table (a1b2c3d)", "fix: round half up (d4e5f6a)"],
      previousCommits: ["feat: add a weights table (a1b2c3d)"],
    })

    expect(section).toBe(
      [
        "## [2.2.0](https://github.com/octo/repo/compare/v2.1.0...v2.2.0) (2027-01-15)",
        "",
        "Adds a weights table.",
        "",
        "### Changes since v2.1.0",
        "",
        "- feat: add a weights table (a1b2c3d)",
        "- fix: round half up (d4e5f6a)",
        "",
        "### Changes since v2.1.2",
        "",
        "- feat: add a weights table (a1b2c3d)",
        "",
      ].join("\n"),
    )
  })

  test("one list when both ranges are the same, and no notes when none are given", () => {
    const section = renderSection({
      repository: REPOSITORY,
      date: "2027-01-15",
      plan: { version: "2.1.3", tag: "v2.1.3", previousTag: "v2.1.2", cumulativeTag: "v2.1.2" },
      notes: " \n",
      cumulativeCommits: ["fix: round half up (d4e5f6a)"],
      previousCommits: ["fix: round half up (d4e5f6a)"],
    })

    expect(section).toBe(
      [
        "## [2.1.3](https://github.com/octo/repo/compare/v2.1.2...v2.1.3) (2027-01-15)",
        "",
        "### Changes since v2.1.2",
        "",
        "- fix: round half up (d4e5f6a)",
        "",
      ].join("\n"),
    )
  })
})

describe("planning from a checkout (ADR-0021 decision 2)", () => {
  test("a minor release lists both ranges, newest first, without merges and release commits", () => {
    const root = makeRepository()

    commit(root, "feat!: first")
    git(root, "tag", "v2.1.0")
    const fix = commit(root, "fix: round half up")
    commit(root, "chore(release): 2.1.1")
    git(root, "tag", "v2.1.1")
    git(root, "checkout", "--quiet", "-b", "side")
    const side = commit(root, "docs: explain weights")
    git(root, "checkout", "--quiet", "main")
    git(root, "merge", "--quiet", "--no-ff", "-m", "Merge pull request #9", "side")
    const feature = commit(root, "feat: add a weights table")
    const planned = planFromRepository({ BUMP: "minor", NOTES: "Weights.", GITHUB_REPOSITORY: REPOSITORY }, root, TODAY)

    expect(planned).toMatchObject({
      ok: true,
      value: {
        plan: { version: "2.2.0", tag: "v2.2.0", previousTag: "v2.1.1", cumulativeTag: "v2.1.0" },
        sha: git(root, "rev-parse", "HEAD"),
      },
    })
    expect(planned.ok && planned.value.section).toBe(
      [
        "## [2.2.0](https://github.com/octo/repo/compare/v2.1.0...v2.2.0) (2027-01-15)",
        "",
        "Weights.",
        "",
        "### Changes since v2.1.0",
        "",
        `- feat: add a weights table (${feature})`,
        `- docs: explain weights (${side})`,
        `- fix: round half up (${fix})`,
        "",
        "### Changes since v2.1.1",
        "",
        `- feat: add a weights table (${feature})`,
        `- docs: explain weights (${side})`,
        "",
      ].join("\n"),
    )
    expect(planned.ok && planned.value.summary).toContain("| Mode | preview: nothing is written |")
    expect(planned.ok && planned.value.summary).toContain("| Cumulative range | v2.1.0..HEAD |")
  })

  test("a tag on another branch is not the base, and still blocks its version", () => {
    const root = makeRepository()

    commit(root, "feat: first")
    git(root, "tag", "v1.0.3")
    git(root, "checkout", "--quiet", "-b", "stale")
    commit(root, "chore: bump version")
    git(root, "tag", "v1.1.0")
    git(root, "checkout", "--quiet", "main")
    commit(root, "fix: one")

    expect(planFromRepository({ BUMP: "patch" }, root, TODAY)).toMatchObject({ ok: true, value: { plan: { tag: "v1.0.4" } } })
    expect(planFromRepository({ BUMP: "minor" }, root, TODAY)).toEqual({
      ok: false,
      error: "The tag v1.1.0 already exists.",
    })
  })

  test("nothing since the previous tag is an error", () => {
    const root = makeRepository()

    commit(root, "feat: first")
    git(root, "tag", "v1.0.3")

    expect(planFromRepository({ BUMP: "patch" }, root, TODAY)).toEqual({
      ok: false,
      error: "There is no commit to release since v1.0.3.",
    })
  })

  test("a missing bump is an error", () => {
    const root = makeRepository()

    commit(root, "feat: first")
    git(root, "tag", "v1.0.3")

    expect(planFromRepository({}, root, TODAY)).toMatchObject({ ok: false })
  })

  test("a folder that is not a checkout is an error", () => {
    const root = mkdtempSync(join(tmpdir(), "release-plan-"))

    roots.push(root)

    expect(planFromRepository({ BUMP: "patch" }, root, TODAY)).toEqual({
      ok: false,
      error: "The checkout's tags and commit could not be read.",
    })
  })
})

describe("the workflow step (ADR-0021 decision 2)", () => {
  const withQuietConsole = (run: () => number): number => {
    const log = spyOn(console, "log").mockImplementation(() => {})
    const error = spyOn(console, "error").mockImplementation(() => {})

    try {
      return run()
    } finally {
      log.mockRestore()
      error.mockRestore()
    }
  }

  const releasable = (): string => {
    const root = makeRepository()

    commit(root, "feat: first")
    git(root, "tag", "v1.0.3")
    commit(root, "feat!: exact number core")

    return root
  }

  test("a plan writes the outputs and the summary", () => {
    const root = releasable()
    const output = join(root, "output.txt")
    const summary = join(root, "summary.md")
    const env = {
      BUMP: "major",
      NOTES: "Line one.\nLine two.",
      PREVIEW: "false",
      GITHUB_REPOSITORY: REPOSITORY,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
    }

    expect(withQuietConsole(() => runReleasePlan(env, root, TODAY))).toBe(0)

    const outputs = Object.fromEntries(
      readFileSync(output, "utf8")
        .trim()
        .split("\n")
        .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    )
    const section = Buffer.from(outputs["section_b64"] ?? "", "base64").toString("utf8")

    expect(outputs["version"]).toBe("2.0.0")
    expect(outputs["tag"]).toBe("v2.0.0")
    expect(outputs["sha"]).toBe(git(root, "rev-parse", "HEAD"))
    expect(Object.keys(outputs)).toEqual(["version", "tag", "sha", "section_b64"])
    expect(section).toContain("## [2.0.0](https://github.com/octo/repo/compare/v1.0.3...v2.0.0) (2027-01-15)")
    expect(section).toContain("Line one.\nLine two.")
    expect(readFileSync(summary, "utf8")).toContain("| Mode | release |")
    expect(readFileSync(summary, "utf8")).toContain(section)
  })

  test("a plan needs no output files", () => {
    const root = releasable()

    expect(withQuietConsole(() => runReleasePlan({ BUMP: "major" }, root, TODAY))).toBe(0)
  })

  test("a failed plan exits with 1 and says why in the summary", () => {
    const root = releasable()
    const output = join(root, "output.txt")
    const summary = join(root, "summary.md")
    const env = { BUMP: "huge", GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary }

    writeFileSync(output, "")

    expect(withQuietConsole(() => runReleasePlan(env, root, TODAY))).toBe(1)
    expect(readFileSync(output, "utf8")).toBe("")
    expect(readFileSync(summary, "utf8")).toBe(
      '## Release plan failed\n\nThe bump must be patch, minor or major; got "huge".\n',
    )
  })

  test("a failed plan needs no summary file", () => {
    const root = releasable()

    expect(withQuietConsole(() => runReleasePlan({ BUMP: "huge" }, root, TODAY))).toBe(1)
  })
})
