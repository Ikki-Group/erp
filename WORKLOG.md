# Worklog

Shared, append-only log of finished units of work by every agent and person. Read the last ~20 entries before starting, to see what just changed and what is open. Rules are in `AGENTS.md` (Git and Worklog).
Format, one entry per line, newest at the bottom:
`- YYYY-MM-DD <agent> [<area>]: what changed and why. Open: <follow-up, if any>.`
No sha: `git log -- WORKLOG.md` maps each entry to its commit. Past ~200 lines, move entries older than 30 days to `docs/worklog-archive.md`.

---

- 2026-11-21 kiro [tooling]: added AGENTS.md hard rules + Definition of Done, skills `ikki-web-ui`/`ikki-server-slice`/`ikki-db-change`, WORKLOG.md, DESIGN.md; modelled on valto/arizta. Open: sidebar search button contrast needs a browser check.
- 2026-11-21 kiro [tooling]: removed .kiro (steering merged into DESIGN.md, hooks and mcp.json dropped); AGENTS.md + .agents/skills are the single source.
- 2026-11-30 kiro [web]: sidebar search button restyled as muted field (bg-sidebar-accent/50, text /70, soft Kbd chips); checked 1474x986 light+dark, overflow 0. Open: other viewports (390x844) not checked.
