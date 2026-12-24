# Issue tracker: local markdown

Issues and specs live as markdown files in `.scratch/` at the repo root. The folder is gitignored: it is a local workspace, not shared through git or visible to CI. There is no GitHub Issues flow and no `gh issue` use.

## Conventions

- One feature or effort per directory: `.scratch/<feature-slug>/`.
- The spec is `.scratch/<feature-slug>/spec.md`.
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order. Never one combined tickets file.
- Triage state is a `Status:` line near the top of each issue file. The allowed values are the role strings in `triage-labels.md`.
- Blocking edges are a `Blocked by: NN, NN` line near the top. Use `None` when the ticket can start now.
- Comments and conversation history append to the bottom of the file under a `## Comments` heading.
- Wayfinding efforts use `.scratch/<effort>/map.md` with child tickets under `issues/`. A `Type:` line records the ticket type and `Status:` records `claimed` or `resolved`.

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/`, creating the directory if needed. Pick a short kebab-case slug for the feature.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The owner normally passes the path or the ticket number. To list the queue, scan `.scratch/*/issues/*.md` and read each `Status:` line.

## Skills that use this tracker

`to-tickets`, `to-spec`, `triage`.

## Pull requests as a triage surface

**No.** External pull requests are not part of the triage queue.

## Keeping work

`.scratch/` is not backed up by git. Record what matters for the whole team in `WORKLOG.md`, `docs/adr/` or a spec under `docs/`. Delete a feature folder when its tickets are done, or keep it; nothing depends on it.
