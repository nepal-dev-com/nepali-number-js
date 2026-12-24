import { describe, expect, test } from "bun:test"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

// How the workflows test, build and release is decided in ADR-0019, ADR-0020, ADR-0021 and ADR-0022.
const WORKFLOWS_DIR = ".github/workflows"
const PUBLISHING_WORKFLOW = "release.yml"
const WRITING_JOB = "tag"
const PUBLISHING_JOB = "publish"
const REPOSITORY_GUARD = "github.repository == 'nepal-dev-com/nepali-number-js'"
const BRANCH_GUARD = "github.ref == 'refs/heads/main'"
const PUSH_GUARD = "github.event_name == 'push'"
const COVERAGE_ACTION = "codecov/codecov-action"
const REMOVED_FILES = ["release-please-config.json", ".release-please-manifest.json"]
const BUN_VERSION_FILE = ".bun-version"

const repositoryRoot = resolve(import.meta.dir, "..")

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const parse = (text: string, parser: (text: string) => unknown): unknown => {
  try {
    return parser(text)
  } catch {
    return undefined
  }
}

const isPinned = (action: string): boolean => {
  const [name = "", ref = ""] = action.split("@")

  return name.includes("/") && ref.length === 40 && Array.from(ref).every((c) => "0123456789abcdef".includes(c))
}

const namedJobsOf = (workflow: Record<string, unknown>): [string, Record<string, unknown>][] => {
  const jobs = workflow["jobs"]

  return isRecord(jobs)
    ? Object.entries(jobs).flatMap(([name, job]): [string, Record<string, unknown>][] => (isRecord(job) ? [[name, job]] : []))
    : []
}

const stepsOf = (job: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(job["steps"]) ? job["steps"].filter(isRecord) : []

const text = (value: unknown): string => (typeof value === "string" ? value : "")

const actionsOf = (workflow: Record<string, unknown>): string[] =>
  namedJobsOf(workflow).flatMap(([, job]) =>
    [job, ...stepsOf(job)].map((holder) => holder["uses"]).filter((uses) => typeof uses === "string"),
  )

const grants = (holder: Record<string, unknown>, scope: string): boolean => {
  const permissions = holder["permissions"]

  return permissions === "write-all" || (isRecord(permissions) && permissions[scope] === "write")
}

const checkPermissions = (file: string, workflow: Record<string, unknown>): string[] => {
  const releases = file === PUBLISHING_WORKFLOW
  const holders: [string, Record<string, unknown>][] = [["", workflow], ...namedJobsOf(workflow)]
  const problems: string[] = []

  for (const [name, holder] of holders) {
    const where = name === "" ? file : `${file}: the ${name} job`

    if (grants(holder, "id-token") && !(releases && name === PUBLISHING_JOB)) {
      problems.push(`${where} asks for id-token: write`)
    }

    if (grants(holder, "contents") && !(releases && name === WRITING_JOB)) {
      problems.push(`${where} can write to the repository`)
    }
  }

  return problems
}

const checkCoverage = (file: string, workflow: Record<string, unknown>): string[] =>
  namedJobsOf(workflow)
    .flatMap(([, job]) => stepsOf(job))
    .filter((step) => text(step["uses"]).startsWith(`${COVERAGE_ACTION}@`))
    .filter((step) => !text(step["if"]).includes(PUSH_GUARD) || !text(step["if"]).includes(REPOSITORY_GUARD))
    .map(() => `${file} uploads coverage outside a push to main of the repository`)

const checkRelease = (workflow: Record<string, unknown>): string[] => {
  const file = PUBLISHING_WORKFLOW
  const problems: string[] = []
  const triggers = workflow["on"]

  if (!isRecord(triggers) || Object.keys(triggers).join() !== "workflow_dispatch") {
    problems.push(`${file} starts by something other than workflow_dispatch`)
  }

  for (const [name, job] of namedJobsOf(workflow)) {
    const condition = text(job["if"])

    if (!condition.includes(REPOSITORY_GUARD) || !condition.includes(BRANCH_GUARD)) {
      problems.push(`${file}: the ${name} job can run outside main of the repository`)
    }

    if (stepsOf(job).some((step) => text(step["run"]).includes("${{"))) {
      problems.push(`${file}: the ${name} job puts an expression inside a run line`)
    }

    if (name !== WRITING_JOB) {
      continue
    }

    if (stepsOf(job).some((step) => "uses" in step && !text(step["uses"]).startsWith("actions/checkout@"))) {
      problems.push(`${file}: the ${name} job uses an action other than checkout`)
    }

    // The job that can write to main installs nothing and runs no project code (ADR-0021 decision 2).
    if (stepsOf(job).some((step) => /\b(bun|bunx|npm|npx|tsc|tsdown)\b/.test(text(step["run"])))) {
      problems.push(`${file}: the ${name} job installs or runs project code`)
    }
  }

  return problems
}

const checkWorkflows = (root: string): string[] => {
  const problems: string[] = []
  const workflowsPath = join(root, WORKFLOWS_DIR)
  const files = existsSync(workflowsPath)
    ? readdirSync(workflowsPath).filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    : []

  if (!files.includes(PUBLISHING_WORKFLOW)) {
    problems.push(`${WORKFLOWS_DIR}/${PUBLISHING_WORKFLOW} is missing`)
  }

  for (const file of files) {
    const source = readFileSync(join(workflowsPath, file), "utf8")
    const workflow = parse(source, Bun.YAML.parse)

    if (!isRecord(workflow)) {
      problems.push(`${file} does not parse as a YAML mapping`)
      continue
    }

    if (!("permissions" in workflow)) {
      problems.push(`${file} declares no permissions`)
    }

    if (source.includes("pull_request_target")) {
      problems.push(`${file} uses pull_request_target`)
    }

    for (const action of actionsOf(workflow)) {
      if (!isPinned(action)) {
        problems.push(`${file}: ${action} is not pinned to a commit`)
      }
    }

    problems.push(...checkPermissions(file, workflow), ...checkCoverage(file, workflow))

    if (file === PUBLISHING_WORKFLOW) {
      problems.push(...checkRelease(workflow))
    }
  }

  for (const file of REMOVED_FILES) {
    if (existsSync(join(root, file))) {
      problems.push(`${file} is still present`)
    }
  }

  const bunVersion = readFileSync(join(root, BUN_VERSION_FILE), "utf8").trim().split(".")

  if (bunVersion.length !== 3 || bunVersion.some((part) => part === "" || Number.isNaN(Number(part)))) {
    problems.push(`${BUN_VERSION_FILE} does not hold an exact version`)
  }

  return problems
}

const PIN = "0123456789abcdef0123456789abcdef01234567"
const GUARD = `${REPOSITORY_GUARD} && ${BRANCH_GUARD}`

const workflowText = (uses: string, jobPermissions = "contents: read"): string =>
  `name: Sample\non:\n  push:\n    branches: [main]\npermissions:\n  contents: read\njobs:\n  check:\n    runs-on: ubuntu-24.04\n    permissions:\n      ${jobPermissions}\n    steps:\n      - uses: ${uses}\n      - run: echo done\n`

const releaseJob = (name: string, permissions: string, run: string, condition = GUARD): string =>
  `  ${name}:\n    if: ${condition}\n    runs-on: ubuntu-24.04\n    permissions:\n      ${permissions}\n    steps:\n      - uses: actions/checkout@${PIN}\n      - env:\n          BUMP: \${{ inputs.bump }}\n        run: ${run}\n`

const releaseText = (jobs: string[], trigger = "  workflow_dispatch:\n"): string =>
  `name: Release\non:\n${trigger}permissions:\n  contents: read\njobs:\n${jobs.join("")}`

const PLAN_JOB = releaseJob("plan", "contents: read", "bun run test")
const TAG_JOB = releaseJob(WRITING_JOB, "contents: write", 'git push origin "$TAG"')
const PUBLISH_JOB = releaseJob(PUBLISHING_JOB, "id-token: write", "npm publish")

const makeFixture = (): string => {
  const root = mkdtempSync(join(tmpdir(), "workflows-"))

  mkdirSync(join(root, WORKFLOWS_DIR), { recursive: true })
  writeFileSync(join(root, WORKFLOWS_DIR, "ci.yml"), workflowText(`actions/checkout@${PIN}`))
  writeFileSync(join(root, WORKFLOWS_DIR, PUBLISHING_WORKFLOW), releaseText([PLAN_JOB, TAG_JOB, PUBLISH_JOB]))
  writeFileSync(join(root, BUN_VERSION_FILE), "1.4.4\n")

  return root
}

const withFixture = (breakIt: (root: string) => void): string[] => {
  const root = makeFixture()

  try {
    breakIt(root)

    return checkWorkflows(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

const ci = (root: string): string => join(root, WORKFLOWS_DIR, "ci.yml")

const release = (root: string): string => join(root, WORKFLOWS_DIR, PUBLISHING_WORKFLOW)

const coverageStep = (condition: string): string =>
  `      - uses: ${COVERAGE_ACTION}@${PIN}\n        if: ${condition}\n`

describe("the GitHub workflows and the release files (ADR-0019, ADR-0020, ADR-0021)", () => {
  test("the repository passes every check", () => {
    expect(checkWorkflows(repositoryRoot)).toEqual([])
  })

  test("CI builds on Node.js 22, 24 and 26 (ADR-0022)", () => {
    const workflow = parse(readFileSync(ci(repositoryRoot), "utf8"), Bun.YAML.parse)
    const quality = isRecord(workflow) ? namedJobsOf(workflow).find(([name]) => name === "quality")?.[1] : undefined
    const strategy = quality?.["strategy"]
    const matrix = isRecord(strategy) ? strategy["matrix"] : undefined

    expect(isRecord(matrix) ? matrix["node-version"] : undefined).toEqual([22, 24, 26])
  })

  test("a valid fixture passes", () => {
    expect(withFixture(() => {})).toEqual([])
  })

  test("a missing release workflow is reported", () => {
    const problems = withFixture((root) => {
      rmSync(join(root, WORKFLOWS_DIR, PUBLISHING_WORKFLOW))
    })

    expect(problems).toEqual([`${WORKFLOWS_DIR}/${PUBLISHING_WORKFLOW} is missing`])
  })

  test("a workflow that is not YAML is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), "jobs: [unclosed\n")
    })

    expect(problems).toEqual(["ci.yml does not parse as a YAML mapping"])
  })

  test("a workflow without permissions is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), readFileSync(ci(root), "utf8").replace("permissions:\n  contents: read\n", ""))
    })

    expect(problems).toEqual(["ci.yml declares no permissions"])
  })

  test("pull_request_target is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), readFileSync(ci(root), "utf8").replace("  push:", "  pull_request_target:"))
    })

    expect(problems).toEqual(["ci.yml uses pull_request_target"])
  })

  test("an action pinned to a tag is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), workflowText("actions/checkout@v7"))
    })

    expect(problems).toEqual(["ci.yml: actions/checkout@v7 is not pinned to a commit"])
  })

  test("an action pinned to a short commit is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), workflowText(`actions/checkout@${PIN.slice(0, 7)}`))
    })

    expect(problems).toEqual([`ci.yml: actions/checkout@${PIN.slice(0, 7)} is not pinned to a commit`])
  })

  test("a called workflow pinned to a branch is reported", () => {
    const problems = withFixture((root) => {
      const called = "  call:\n    uses: octo/repo/.github/workflows/build.yml@main\n"
      writeFileSync(ci(root), readFileSync(ci(root), "utf8") + called)
    })

    expect(problems).toEqual(["ci.yml: octo/repo/.github/workflows/build.yml@main is not pinned to a commit"])
  })

  test("id-token: write outside the release workflow is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), workflowText(`actions/checkout@${PIN}`, "id-token: write"))
    })

    expect(problems).toEqual(["ci.yml: the check job asks for id-token: write"])
  })

  test("write-all outside the release workflow is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(ci(root), readFileSync(ci(root), "utf8").replace("permissions:\n  contents: read", "permissions: write-all"))
    })

    expect(problems).toEqual(["ci.yml asks for id-token: write", "ci.yml can write to the repository"])
  })

  test("contents: write outside the tag job is reported", () => {
    const inCi = withFixture((root) => {
      writeFileSync(ci(root), workflowText(`actions/checkout@${PIN}`, "contents: write"))
    })
    const inPlan = withFixture((root) => {
      const plan = releaseJob("plan", "contents: write", "bun run test")
      writeFileSync(release(root), releaseText([plan, TAG_JOB, PUBLISH_JOB]))
    })

    expect(inCi).toEqual(["ci.yml: the check job can write to the repository"])
    expect(inPlan).toEqual(["release.yml: the plan job can write to the repository"])
  })

  test("id-token: write outside the publish job is reported", () => {
    const problems = withFixture((root) => {
      const tag = releaseJob(WRITING_JOB, "id-token: write", 'git push origin "$TAG"')
      writeFileSync(release(root), releaseText([PLAN_JOB, tag, PUBLISH_JOB]))
    })

    expect(problems).toEqual(["release.yml: the tag job asks for id-token: write"])
  })

  test("a release that starts by a push is reported", () => {
    const alone = withFixture((root) => {
      writeFileSync(release(root), releaseText([PLAN_JOB, TAG_JOB, PUBLISH_JOB], "  push:\n    branches: [main]\n"))
    })
    const beside = withFixture((root) => {
      const triggers = "  workflow_dispatch:\n  push:\n    branches: [main]\n"
      writeFileSync(release(root), releaseText([PLAN_JOB, TAG_JOB, PUBLISH_JOB], triggers))
    })

    expect(alone).toEqual(["release.yml starts by something other than workflow_dispatch"])
    expect(beside).toEqual(["release.yml starts by something other than workflow_dispatch"])
  })

  test("a release job without the repository or the branch check is reported", () => {
    const noRepository = withFixture((root) => {
      const publish = releaseJob(PUBLISHING_JOB, "id-token: write", "npm publish", BRANCH_GUARD)
      writeFileSync(release(root), releaseText([PLAN_JOB, TAG_JOB, publish]))
    })
    const noBranch = withFixture((root) => {
      const plan = releaseJob("plan", "contents: read", "bun run test", REPOSITORY_GUARD)
      writeFileSync(release(root), releaseText([plan, TAG_JOB, PUBLISH_JOB]))
    })
    const noCondition = withFixture((root) => {
      writeFileSync(release(root), releaseText([PLAN_JOB, TAG_JOB.replace(`    if: ${GUARD}\n`, ""), PUBLISH_JOB]))
    })

    expect(noRepository).toEqual(["release.yml: the publish job can run outside main of the repository"])
    expect(noBranch).toEqual(["release.yml: the plan job can run outside main of the repository"])
    expect(noCondition).toEqual(["release.yml: the tag job can run outside main of the repository"])
  })

  test("an input inside a run line is reported", () => {
    const problems = withFixture((root) => {
      const plan = releaseJob("plan", "contents: read", "echo \${{ inputs.notes }}")
      writeFileSync(release(root), releaseText([plan, TAG_JOB, PUBLISH_JOB]))
    })

    expect(problems).toEqual(["release.yml: the plan job puts an expression inside a run line"])
  })

  test("a tag job that installs, tests or builds is reported", () => {
    for (const run of ["bun install --frozen-lockfile", "bun run test", "npm ci", "npx tsdown"]) {
      const problems = withFixture((root) => {
        writeFileSync(release(root), releaseText([PLAN_JOB, releaseJob(WRITING_JOB, "contents: write", run), PUBLISH_JOB]))
      })

      expect(problems).toEqual(["release.yml: the tag job installs or runs project code"])
    }
  })

  test("a tag job that uses another action is reported", () => {
    const problems = withFixture((root) => {
      const tag = `${TAG_JOB}      - uses: oven-sh/setup-bun@${PIN}\n`
      writeFileSync(release(root), releaseText([PLAN_JOB, tag, PUBLISH_JOB]))
    })

    expect(problems).toEqual(["release.yml: the tag job uses an action other than checkout"])
  })

  test("a coverage upload limited to pushes to main of the repository passes", () => {
    const problems = withFixture((root) => {
      const step = coverageStep(`${PUSH_GUARD} && ${REPOSITORY_GUARD}`)
      writeFileSync(ci(root), workflowText(`actions/checkout@${PIN}`) + step)
    })

    expect(problems).toEqual([])
  })

  test("a coverage upload on a pull request or on a fork is reported", () => {
    const anyEvent = withFixture((root) => {
      writeFileSync(ci(root), workflowText(`actions/checkout@${PIN}`) + coverageStep(REPOSITORY_GUARD))
    })
    const anyRepository = withFixture((root) => {
      writeFileSync(ci(root), workflowText(`actions/checkout@${PIN}`) + coverageStep(PUSH_GUARD))
    })
    const always = withFixture((root) => {
      writeFileSync(ci(root), `${workflowText(`actions/checkout@${PIN}`)}      - uses: ${COVERAGE_ACTION}@${PIN}\n`)
    })
    const expected = ["ci.yml uploads coverage outside a push to main of the repository"]

    expect(anyEvent).toEqual(expected)
    expect(anyRepository).toEqual(expected)
    expect(always).toEqual(expected)
  })

  test("a release-please file left behind is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(join(root, REMOVED_FILES[0] ?? ""), "{}\n")
    })

    expect(problems).toEqual([`${REMOVED_FILES[0]} is still present`])
  })

  test("a Bun version that is not exact is reported", () => {
    const problems = withFixture((root) => {
      writeFileSync(join(root, BUN_VERSION_FILE), "latest\n")
    })

    expect(problems).toEqual([`${BUN_VERSION_FILE} does not hold an exact version`])
  })
})
