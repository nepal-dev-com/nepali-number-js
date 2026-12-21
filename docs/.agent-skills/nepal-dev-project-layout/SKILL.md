---
name: nepal-dev-project-layout
description: "For a package or project documenting itself in Nepal Dev Verse from its own repository: where everything goes (docs/content/ and docs/diagrams/, mirrored to the site), the catalogue entry in meta.json, the overview and sidebar order, and a project made of several repositories. Read before creating a project folder, editing a meta.json or catalog, or working on a multi-repository project."
---

# nepal-dev-project-layout

Part of this repository's working agreement (ADR-0045): as binding as `AGENTS.md`, which holds the rules every task needs. The text below is the depth of the sections named in each heading; a `§N` in it is a section of `PROJECT_AGENTS.md`, which a project holds as `docs/AGENTS.md`. Links are relative to this file in the site's repository.

## First

- Write only `docs/content/` and `docs/diagrams/` in your repository. Anything else on the site is a change to the site: propose it.
- The slug, the list of repositories, their ids and which one is primary are agreed with the owner. Don't invent them.
- `visibility` must be `public`. A private repository is listed without `url`, or not at all: ask the owner.
- `featured` is the owner's call.
- On a multi-repository project, only the primary repository writes the shared files.

## Where everything goes (`PROJECT_AGENTS.md` §3)

Each project or package writes its pages in **`docs/content/`** of its own repository, published at
**`/<project-slug>`**, and its diagrams in **`docs/diagrams/`**. The sync mirrors them to the site's
`content/<project-slug>/` and `diagrams/<project-slug>/` (ADR-0050). The slug is in
`docs/nepal-dev.json`.

A package, which always has version lines:

```
docs/content/
├── meta.json              # title, description and the `catalog` entry (§3.1)
├── index.mdx              # the overview, at /<project-slug>
├── user-guide/                   # USER DOCS (§4.1), one folder per version (§5)
│   ├── meta.json          # {"title": "User guide"}; optional "pages" orders the older lines
│   ├── dev/               # unreleased work on the default branch, at /<project-slug>/user-guide/dev
│   │   ├── meta.json      # {"title": "dev", "version": "4.0.0-dev", "channel": "dev"}
│   │   ├── index.mdx
│   │   └── ...
│   ├── v3/                # a released line; the folder name is yours
│   │   ├── meta.json      # {"name": "v3.2", "version": "3.2.0", "channel": "latest"} → /<project-slug>/user-guide/v3.2
│   │   └── ...
│   └── lts-2/             # an older line
│       ├── meta.json      # {"name": "2.x LTS", "version": "2.9.1", "channel": "legacy"} → /<project-slug>/user-guide/2.x-lts
│       └── ...
└── maintainer-guide/              # MAINTAINER DOCS (§4.2), not versioned: the default branch
    ├── meta.json          # {"title": "Maintainer guide"}; optional "pages" orders the sidebar
    ├── adr/               # your ADRs, if you keep them: index.mdx + ADR-NNNN-*.mdx
    └── ...                # architecture, local setup, tests, releasing, contributing

docs/diagrams/
├── request-flow.json      # the Archify source (not served)
└── request-flow.html      # the checked Archify view, published at /diagrams/<project-slug>/request-flow.html
```

A project without releases has the same shape, with its pages directly in `user-guide/`. With releases
it uses `dev/` and one released line (§5). A project of several repositories adds a folder per
repository (§6).

**The address follows the folder:**

| File | Address |
|---|---|
| `docs/content/index.mdx` | `/<slug>` |
| `docs/content/user-guide/<line>/<page>.mdx` | `/<slug>/user-guide/<line's URL segment>/<page>` |
| `docs/content/user-guide/<page>.mdx` (a project without lines) | `/<slug>/user-guide/<page>` |
| `docs/content/maintainer-guide/<page>.mdx` | `/<slug>/maintainer-guide/<page>` |
| `docs/content/maintainer-guide/adr/index.mdx` | `/<slug>/maintainer-guide/adr` |
| `docs/diagrams/<diagram>.html` | `/diagrams/<slug>/<diagram>.html` |

**Rules for the folders:**

- **The slug is agreed with the owner** before the first sync. Don't invent one.
  `docs` is taken: it is the site itself.
- **Only those two folders are published.** `docs/AGENTS.md`, `docs/.agent-skills/` and
  `docs/nepal-dev.json` never are.
- **Anything else on the site**, such as another project's pages, its code, its configuration or an
  MDX component, is a change to the site itself: propose it in an issue at
  `nepal-dev-com/docs.nepal-dev.com`.
- **Writing and updating pages inside your folders needs no ADR of the site**, as long as they
  follow this guide.

### 3.1 The catalogue entry

The root `meta.json` carries the entry that the home page, search and `llms.txt` are built from:

```json
{
  "title": "lodestar",
  "description": "Keyboard-first command palette for React.",
  "catalog": {
    "kind": "package",
    "ecosystem": "npm",
    "visibility": "public",
    "repository": "https://github.com/example/lodestar",
    "registry": "https://www.npmjs.com/package/lodestar",
    "featured": false
  }
}
```

- `kind` is `package` or `project`.
- `ecosystem` is `npm`, `composer`, `pypi`, `go`, `cargo` or `other`: required for a package,
  optional for a project.
- `visibility` must be `public`.
- `repository` and `registry` are optional `https` URLs. A project of several repositories uses
  `repositories` instead (§6).
- `featured` (default `false`) is the owner's call: ask.

### 3.2 The overview and the sidebar

- **`index.mdx` is the overview, and every track's sidebar starts with it.** The sidebar lists it
  as *Overview*, first in each User guide line (or in `user-guide/` when it has no lines) and in `maintainer-guide/`,
  and the overview itself shows the sidebar of your User guide, or of the Maintainer guide when there is no User guide
  ([ADR-0025](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0025-the-overview-has-the-same-sidebar-as-its-tracks.mdx)).
  Don't add a page of your own to lead back to it.
- **Order pages with `pages`** in a folder's `meta.json`, listing page and folder names.
- **Group a long track with separators.** A `"---Label---"` entry in `pages` draws a small label
  over the folders after it
  ([ADR-0027](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0027-the-sidebar-is-a-scale-ladder-with-one-lifted-orbit.mdx)).
  Use it when a track has more than five or so folders, and put top-level pages before the first
  one.

## A project with several repositories (`PROJECT_AGENTS.md` §6)

A project made of several repositories, such as a frontend, a backend and an API, is still one
folder, one overview and one planet
([ADR-0024](https://github.com/nepal-dev-com/docs.nepal-dev.com/blob/main/content/docs/maintainer-guide/adr/ADR-0024-a-project-can-span-several-repositories.mdx)).
Each repository has its own `docs/`, with the same slug and its own `"repository": "<id>"` in
`docs/nepal-dev.json`, and writes its own folders. Both sets of docs (§4) apply to each repository.

```json
"catalog": {
  "kind": "project",
  "visibility": "public",
  "repositories": [
    { "id": "frontend", "name": "Frontend", "url": "https://github.com/example/acme-web", "primary": true },
    { "id": "backend", "name": "Backend", "url": "https://github.com/example/acme-server" },
    { "id": "api", "name": "API" }
  ]
}
```

- **`repositories`** replaces `repository`: two or more, on a project only. `id` is the
  repository's folder name: lowercase letters, digits and hyphens, unique, not `dev`, `latest`,
  `adr` or a line's URL segment. `name` is what readers see (the `id` without it). `url` is an
  optional `https` URL. Exactly one repository has `primary: true`.
- **A private repository** is listed without `url`, or not at all: listing it publishes its name
  and location. Ask the owner.
- **Folders.** Each repository's pages go in `user-guide/<id>/` and `maintainer-guide/<id>/`; either may be
  missing. With lines, the folders sit inside each line: `user-guide/dev/<id>/`, `user-guide/<line>/<id>/`.
  Pages about the whole project (an architecture across the repositories) sit beside them. A
  repository folder shows as a sidebar station titled with the repository's `name`, unless its
  `meta.json` sets a `title`.

  As the site holds them, mirrored from the three repositories:

  ```
  content/acme/
  ├── meta.json        # catalog.repositories: frontend (primary), backend, api
  ├── index.mdx
  ├── user-guide/
  │   ├── frontend/
  │   ├── backend/
  │   └── api/
  └── maintainer-guide/
      ├── architecture.mdx
      ├── frontend/
      ├── backend/
      └── api/
  ```

- **Who writes what.** The **primary** repository writes the root `meta.json`, `index.mdx`,
  `user-guide/meta.json`, `maintainer-guide/meta.json`, each line's `meta.json`, every page outside a
  repository folder, and does releases. **Every other repository** writes only its own folders
  and its diagrams, named `docs/diagrams/<id>-<name>.json` and `.html`; its sync mirrors nothing else. Need a change
  outside your folders? Ask the primary repository's maintainers or the owner. The build cannot
  check which repository wrote a shared file; keep to the rule.
- **The list of repositories, their ids and which one is primary** are agreed with the owner,
  like the slug.
