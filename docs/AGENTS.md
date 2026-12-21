# Documenting a project in Nepal Dev Verse — guide for project repositories

**Nepal Dev Verse** ([docs.nepal-dev.com](https://docs.nepal-dev.com)) is the documentation platform for
packages and projects by Nepalese developers all over the world, part of
[nepal-dev.com](https://nepal-dev.com). A package or project writes its documentation in its **own
repository**, in `docs/`, and its CI proposes it to the site. This guide is for the people and AI agents
working in those repositories: what to maintain, where each thing goes, and how versions and diagrams
work. `bun run project:init` copies it into a project as `docs/AGENTS.md`.

> **Status.** The convention is set out in
> [ADR-0050](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0050-projects-keep-their-docs-in-their-own-repository-and-ci-proposes-them-here.mdx)
> and [ADR-0010](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0010-projects-document-themselves-through-a-submodule.mdx),
> and the shape of your pages in
> [ADR-0013](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0013-packages-and-projects-share-one-catalogue-shape.mdx)
> and
> [ADR-0015](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0015-every-entry-lives-at-the-root-in-one-shape-and-one-look.mdx),
> all **Approved**.

The site itself is the repository `nepal-dev-com/docs.nepal-dev.com`, governed by its
[`AGENTS.md`](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/AGENTS.md). You do not change it: your pages reach it through a pull request your CI
prepares (§10). The owner is nepal-dev.com, and `puncoz` decides and approves for it: *ask the owner* in
this guide means ask `puncoz`.

**In short:**

- You maintain **two sets of docs**: **User guide**, for people using it, and **Maintainer guide**, for people
  who look after it (§4).
- You write in **two folders** of your own repository: `docs/content/` and `docs/diagrams/` (§3).
- **The User guide is versioned, the Maintainer guide is not** (§5).
- **Every diagram is Mermaid and Archify together**, on every page, in both tracks (§8).
- **Every page has a `description`**, and the build fails without one. Search and share cards follow
  from it and from where the page sits, automatically (§4.4, §7).
- **Everything in those two folders is published.** Nothing private goes there (§2).
- **Your CI checks every pull request and proposes the merged pages to the site**; the site's
  maintainer reviews and publishes them (§10).

**How this guide is laid out** ([ADR-0045](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0045-agents-md-keeps-the-standing-rules-and-in-house-skills-hold-the-rest.mdx)). This file holds the rules every task needs.
The depth is in four skills beside it, `docs/.agent-skills/nepal-dev-<topic>/SKILL.md` in your
repository. They are part of this guide and as binding as it. **Before starting, check your task
against the table in §13 and read every skill it names, in full.** Where a section says **Depth:**, the
skill it names holds the rest of that section, with its numbered subsections (§3.1, §4.4, §5.2, §8.1
and so on).

**The skills for you** are the three `nepal-dev-project-*` skills and `nepal-dev-diagrams`. Read each
`SKILL.md` from its path. Don't add anything to your own repository's skills folder for this without
your repository's owner. The guide, the skills and the workflow are copies: don't edit them; refresh
them by running `project:init` again (§11).

## 1. Add this to your project's `AGENTS.md` or `CLAUDE.md`

`project:init` prints this block. Paste it as it is.

```markdown
## Documentation (Nepal Dev Verse)

This project's documentation is written in `docs/` and published at docs.nepal-dev.com. Before
changing anything in `docs/`, read `docs/AGENTS.md` and follow it. In short: pages go in
`docs/content/` and diagrams in `docs/diagrams/`; keep the User guide (for users, versioned) and the
Maintainer guide (for maintainers, not versioned) current in the same change as the code; give every
diagram both a Mermaid fence and its Archify view; give every page a frontmatter `description`,
written for someone reading a search result; never put private content there, because everything in
`docs/content/` and `docs/diagrams/` is published; ask the owner when anything is unclear.
```

**A project with several repositories** (§6) adds two lines, with `<repository-id>` this
repository's `id` in the project's catalogue:

```markdown
This repository is `<repository-id>` in the project's catalogue (primary: yes or no). Write only
`docs/content/user-guide/<repository-id>/` (inside each line, when the project has lines),
`docs/content/maintainer-guide/<repository-id>/` and `docs/diagrams/<repository-id>-*`; only the
primary repository writes the project's shared files.
```

## 2. Public only, for now

Every file in `docs/content/` and every diagram's HTML in `docs/diagrams/` is **published**: on the
website, in the search index, in `llms.txt` / `llms-full.txt`, as per-page Markdown, in `sitemap.xml`,
in the page's structured data and on its share image. Published is permanent. **That includes the
Maintainer guide track**: maintainer docs are public too. Every page's address and title also reach the
site's analytics, Vercel Web Analytics and Google Analytics (ADR-0041).

**`noindex` is not privacy.** A `dev` page is left out of search results (§4.4), and it can still be
read by anyone with the link, in `llms-full.txt` and in the site's search. Nothing here keeps a page
private, so there is no setting to look for.

- **A private project adds nothing here.** Keep its documentation out of `docs/content/` until an ADR
  of the site decides how private documentation is kept and served. The sync refuses to run in a
  private repository.
- **A public project's pages carry nothing internal**: no secrets, tokens, internal hostnames,
  client names, personal data, or private code.
- **Unsure whether something is public? Ask the owner.** Never decide it yourself.
- **What you publish here is licensed.** Your pages and diagrams are published under
  [CC BY 4.0](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/LICENSE-CONTENT), and code examples inside a page under [MIT](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/LICENSE) (ADR-0046). If
  your project cannot accept that, don't publish here: ask the owner.

## 3. Where everything goes

```
docs/
├── AGENTS.md          # this guide (a copy; refreshed by project:init)
├── nepal-dev.json     # { "slug": "<project-slug>" }, and "repository": "<id>" in a project of several
├── .agent-skills/     # the four skills (copies)
├── content/           # YOUR PAGES, published at /<project-slug>
└── diagrams/          # YOUR DIAGRAMS, published at /diagrams/<project-slug>/
```

`docs/content/` becomes the site's `content/<project-slug>/`, and `docs/diagrams/` its
`diagrams/<project-slug>/`. The site's copy is a mirror: a file you remove is removed there.

**Rules for the folders:**

- **The slug is agreed with the owner** before the first sync. Don't invent one. `docs` is taken: it
  is the site itself.
- **Only `docs/content/` and `docs/diagrams/` are published.** The guide, the skills and
  `nepal-dev.json` never are.
- **Anything else on the site**, such as another project's pages, its code, its configuration or an
  MDX component, is a change to the site itself. Propose it in an issue at
  `nepal-dev-com/docs.nepal-dev.com`; don't work around it.
- **Writing and updating pages in your folders needs no ADR of the site**, as long as they follow
  this guide.

**Depth:** `docs/.agent-skills/nepal-dev-project-layout/SKILL.md` holds the folder tree for a package
and a project, the address each file gets, the catalogue entry in the root `meta.json` (§3.1), and
the overview and sidebar order (§3.2). Read it before creating a folder or editing a `meta.json`.

## 4. Two sets of docs to maintain

**Every package and project maintains both.** They have different readers, so a page belongs in
exactly one. The test: does the reader need your repository open? If not, it is the User guide. If so, it is
Maintainer guide.

The build lets a track be missing, and the switch between them then hides it. That is only for a
track with nothing to say yet, such as a brand-new project. It is not a way to skip one.

### 4.3 When to update which

Update the docs **in the same change as the code**, in the same pull request:

| You changed… | Update |
|---|---|
| Public behaviour, an API, an option, a default or an install step | User guide, in `user-guide/dev/` (or `user-guide/` on a project without lines) |
| Internals, the build, the tests, the release process | Maintainer guide |
| A decision worth keeping | A new ADR in `maintainer-guide/adr/` |
| A flow that a diagram shows | The diagram's Mermaid **and** its Archify view (§8) |
| Something released | §5.2 |

**Depth:** `docs/.agent-skills/nepal-dev-project-pages/SKILL.md` holds which pages the User guide holds (§4.1),
which pages the Maintainer guide holds, its templates, living documents and ADRs, and how people are named in an
ADR (§4.2), and what search engines and share cards get (§4.4). Read it before writing or editing
any page.

## 5. Versions

**Only the User guide is versioned.** The Maintainer guide and the overview have one copy.

**Depth:** `docs/.agent-skills/nepal-dev-project-versions/SKILL.md` holds the lines and their channels,
`version` and `name`, and URL segments (§5.1), how to release (§5.2), and links that don't go stale
(§5.3). Read it before creating or changing a version line, releasing, or linking to a versioned
page.

## 6. A project with several repositories

A project made of several repositories, such as a frontend, a backend and an API, is still one
folder on the site, one overview and one planet
([ADR-0024](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0024-a-project-can-span-several-repositories.mdx)).
Each repository has its own `docs/`, with the same slug and its own `"repository": "<id>"` in
`nepal-dev.json`, and its own sync. Both sets of docs (§4) apply to each repository.

- **Only the primary repository writes the project's shared files** and does releases. Every
  other repository writes only its own folders and its diagrams; its sync mirrors nothing else.
- **The list of repositories, their ids and which one is primary** are agreed with the owner,
  like the slug. **A private repository** is listed without `url`, or not at all: ask the owner.

**Depth:** `docs/.agent-skills/nepal-dev-project-layout/SKILL.md` holds the `repositories` list, the
folders for each repository, and who writes what, in full. Read it before working on a project of
several repositories.

## 7. What every page must do

These are the site's content invariants:

1. **Checked against the code.** Install commands, signatures, options, defaults and supported
   versions are read from your repository's source and manifest, never written from memory.
2. **States the version it documents.** A line's `version` does this for every page in it (§5.1).
3. **Examples run** against that version, with invented values.
4. **Readable as Markdown.** Plain Markdown and the MDX components the site registers only:
   Fumadocs' defaults and `<Diagram>`. Another component is a change to the site (§3). Every
   diagram's Markdown is its Mermaid.

**Depth:** `docs/.agent-skills/nepal-dev-project-pages/SKILL.md` holds the format: `.mdx` and its
escaping, the required `title` and `description` and how to write the description, relative links,
and images. Read it before writing or editing any page.

## 8. Diagrams: Mermaid and Archify, always together

**Every page that has a diagram embeds both**, in the User guide and in the Maintainer guide, with no exceptions
([ADR-0022](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0022-diagrams-show-archify-on-the-page-and-mermaid-in-markdown.mdx)).
Architecture, flows, sequences, states, data flows, ERDs, class diagrams, trees, timelines and
screen wireframes are all diagrams.

| Version | Where it shows | Lives in |
|---|---|---|
| **Archify** | On the page: the interactive view readers see | `docs/diagrams/<name>.html`, with its source `<name>.json` |
| **Mermaid** | Copy Markdown, `/<page>.md`, `llms-full.txt`, GitHub | A fence inside the page's `<Diagram>` |

Both show the same thing, and **both change in the same change**. A Mermaid fence alone, or an
Archify file alone, fails the build. A page names its diagram by the site's address:
`/diagrams/<project-slug>/<name>.html`.

Archify is run from a clone of the site (§11), at the version the site is tested against. Don't
install another copy.

A diagram of anything private never goes in `docs/diagrams/`: its HTML is published. No HTML
prototypes or HTML wireframes.

**Depth:** `docs/.agent-skills/nepal-dev-diagrams/SKILL.md` holds the steps and the Archify commands
(§8.1), screens as wireframes (§8.2), and what the build refuses (§8.3). Read it before writing or
changing a diagram, a flow or a wireframe. Run only the Archify commands it gives.

## 9. What the build checks in your folders

The check on your pull request (§10) builds the site with your pages in it. It fails, naming the
file, on:

- a `docs/content/` without a root `meta.json` and its `catalog`;
- an invalid or non-`public` `catalog`, or a wrong `repositories` list (§6);
- a slug that is not lowercase letters, digits and hyphens, or is reserved: `api`, `auth`,
  `callback`, `sign-in`, `sign-out`, `og`, `apple-icon`, `search`, `static`, `assets`, `public`, `diagrams`,
  `_next`, `docs`;
- a line without `version` or `channel`;
- `channel: "dev"` anywhere but `user-guide/dev/`, or `user-guide/dev/` with another channel;
- a name whose segment is empty, `dev`, `latest` or ends in `.md`, or two lines with the same
  segment;
- pages directly in a versioned `user-guide/`;
- two `latest` lines, `legacy` lines without a `latest`, or a `legacy` line in a project;
- a page with no `description`, naming every such page (§7);
- any diagram problem in §8.3;
- a symbolic link anywhere in the two folders.

Fix the folder rather than working around the check.

## 10. How your pages are published

Your repository carries one workflow, `.github/workflows/nepal-dev-docs.yml`, written by
`project:init`. It has two jobs:

| Job | Runs on | Does |
|---|---|---|
| `check` | Every pull request that touches `docs/` | Builds the site with your pages. No secret, so it runs on a contributor's pull request from a fork. |
| `sync` | A push to your default branch that touches `docs/` | Mirrors your two folders onto the site's `main` as the branch `sync/<project-slug>`, and opens or updates a pull request there. |

- **A contributor changes code and `docs/` in one pull request** to your repository. They need
  nothing from the site.
- **The site's maintainer reviews the sync pull request and merges it. The merge publishes at
  once**, with no preview (ADR-0042). Nothing merges by itself.
- **A repository of `nepal-dev-com`, or the maintainer's own,** syncs with the organisation's GitHub
  App: the pull request opens by itself.
- **Any other repository** syncs to its owner's fork of the site with a deploy key. The run's
  summary holds an *Open pull request* link: click it once, and later pushes update that pull request.
- **Creating the fork, the key, the secrets and the `nepal-dev-docs` environment are a person's
  steps**, set out in the site's User guide. An agent never creates, reads or prints a credential.
- **A correction made on the site by hand is lost at your next sync.** Take it home first (§11).
- This guide adds no rule about commits or branches in your repository: your repository's own rules
  apply.

## 11. Commands

Three commands are run **from a clone of the site**, `nepal-dev-com/docs.nepal-dev.com`, with its
dependencies installed (`bun install`). Below, `<site>` is that clone and `<project>` the path to your
repository.

| Command, run in `<site>` | What it does |
|---|---|
| `bun run project:init <project>` | Refreshes `docs/AGENTS.md`, `docs/.agent-skills/` and the workflow. Starts `docs/content/` when there is none. |
| `bun run project:pull <project>` | Brings the pages the site publishes for your slug into `docs/`. It refuses to replace pages that differ unless given `--force`. |
| `bun run project:preview <project>` | Mirrors your `docs/` into the clone and keeps mirroring on every save. With `bun run dev` in a second terminal, your pages are at `http://localhost:3000/<project-slug>`. With `--once` it mirrors and stops. |

- **Stay in scope.** Read and write only your own repository, and the clone of the site when a
  command above needs it. Never read, search or list anything else (other projects, the home
  directory, dotfiles, global config) unless your repository's owner asks for that place.
- **Run freely:** read-only commands; commands that create, edit, move or delete files inside
  `docs/content/` and `docs/diagrams/`; the three commands above; the Archify commands in §8.1; and,
  in the clone, `bunx next build` to check your pages after a `project:preview`.
- **Hand to the person:** cloning the site and `bun install` in it, if they are not done yet;
  anything that installs elsewhere, publishes, or touches a credential.
- **Never run `bun run build` in the clone**: it also pushes every page to the live search index.
- **Never edit the clone's own files.** A preview leaves your pages in it as uncommitted changes;
  they are never committed there.

## 12. Never guess: ask

When something is undetermined, such as a slug, whether something is public, structure, naming,
which version to document, or a person's GitHub username for an ADR, ask the owner. Don't pick a
plausible answer. Every question gives two to four concrete options, each with a description of
what it means, and a recommendation listed first. The owner may also answer with an idea of their
own.

## 13. Before you finish

**Which skills to read.** Check the task against every row, and read each skill a row names, in
full, before the work it covers. The rows are binding. The skills are in
`docs/.agent-skills/<name>/SKILL.md`.

| Before you… | Read |
|---|---|
| create your folders, or edit a `meta.json`, the catalogue entry or the sidebar order | `nepal-dev-project-layout` |
| work on a project made of several repositories | `nepal-dev-project-layout` |
| write or edit any page, in the User guide or in the Maintainer guide, or an ADR of your project | `nepal-dev-project-pages` |
| create or change a version line, release, or link to a versioned page | `nepal-dev-project-versions` |
| write or change a diagram, a flow or a wireframe, or touch `docs/diagrams/` | `nepal-dev-diagrams` |

**The checklist.**

- [ ] Only `docs/content/` and `docs/diagrams/` changed (on a project of several repositories, only
      your own parts of them, §6).
- [ ] Nothing private, internal or real in the pages or the diagrams (§2).
- [ ] User-facing changes are in the User guide, in the right line; maintainer-facing changes are in the Maintainer guide
      (§4).
- [ ] Commands, signatures, options, defaults and versions were read from the code (§7).
- [ ] A line's `version` matches the manifest, and its `channel` is right (§5).
- [ ] Every diagram has its Mermaid inside a `<Diagram>` and its Archify `.json` and `.html` (§8).
- [ ] Links between pages start with `./` or `../` (§7).
- [ ] Every page has a `description`, written for a search result (§7).
- [ ] The pages build: with `bunx next build` in the clone after `project:preview <project> --once`, or by the `check` job on
      the pull request. Say which, or that neither was run and why.

## 14. Keep this guide current

When the way projects publish here changes, this file changes in the same change in the site's
repository, and so does its `AGENTS.md`. A project takes the new copy with `project:init`.
