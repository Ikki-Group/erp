# Worklog

Shared, append-only log of finished units of work by every agent and person. Read the last ~20 entries before starting, to see what just changed and what is open. Rules are in `AGENTS.md` (Git and Worklog).
Format, one entry per line, newest at the bottom:
`- YYYY-MM-DD <agent> [<area>]: what changed and why. Open: <follow-up, if any>.`
No sha: `git log -- WORKLOG.md` maps each entry to its commit. Past ~200 lines, move entries older than 30 days to `docs/worklog-archive.md`.

---

- 2026-11-21 kiro [tooling]: added AGENTS.md hard rules + Definition of Done, skills `ikki-web-ui`/`ikki-server-slice`/`ikki-db-change`, WORKLOG.md, DESIGN.md; modelled on valto/arizta. Open: sidebar search button contrast needs a browser check.
- 2026-11-21 kiro [tooling]: removed .kiro (steering merged into DESIGN.md, hooks and mcp.json dropped); AGENTS.md + .agents/skills are the single source.
- 2026-11-30 kiro [web]: sidebar search button restyled as muted field (bg-sidebar-accent/50, text /70, soft Kbd chips); checked 1474x986 light+dark, overflow 0. Open: other viewports (390x844) not checked.
- 2026-12-01 kiro [web]: desktop pass 1: removed content-area backdrop (slow paint, tinted cards), table header xs/muted, dashboard collapses empty panels in all-locations mode, Indonesian relative time, one-click location choices on location-required states, aligned company metrics, form footer, header location label. Checked 1474x986 light/dark, overflow 0. Open: suppliers, stock, audit, locations, detail pages, 390x844.
- 2026-12-01 kiro [web,db]: design system audit (ego-browser sweep 36 routes desktop+mobile): FormSection/FormAside template, submit not gated on validity, mobile PageHeader, one h1 per page, StatGrid, LocationRequiredPage everywhere, badge 12px, 11 redundant indexes dropped (migration 0014, not applied). Open: backlog in docs/audit/2026-12-01-design-system-audit.md.
- 2026-12-01 kiro [web,db]: audit pass 2: all full-page forms on FormSection, EntityEditorPage for table/voucher, retry buttons removed, object verbs on create buttons, PageSection headings, POS h1, menu filter mobile; migrations 0014+0015 applied to dev and test (movement enums, voucher check, drop billing_mode/customer_id, opname draft|completed); fixed dashboard opname count. Open: identity PKs, tab patterns, test DB drift (see docs/audit/2026-12-01-design-system-audit.md).
- 2026-12-01 kiro [db]: identity PKs (bigint for stock_movements, audit_logs; migration 0016 hand-fixed for serial→identity), test reset guard checks DB name; dev and test DBs reset + reseeded; server tests 221/221. Open: tab patterns (PageTabs vs Tabs on menu).
- 2026-12-01 kiro [ci]: pushed to dev; CI Server, Web, E2E (151 tests) green. Root check still red from pre-existing knip findings (unused apps/web/src/hooks/use-highlighted-code.ts, lib/highlighter.tsx, dependency shiki; added in eb040282). Open: delete them or wire them up.
- 2026-12-01 kiro [tooling]: knip ignores highlighter files and shiki (kept for AI/Code components); root check green locally.
- 2026-12-23 kiro [docs]: removed root CLAUDE.md; AGENTS.md is the only agent instruction file. Open: update references to CLAUDE.md in apps/server/README.md and .agents/skills (writing-for-agents, setup-matt-pocock-skills).
- 2026-12-23 kiro [docs]: removed tracked .scratch planning docs (backend-redesign, ui-integration-session, web-data-fetching-redesign, misc notes); not referenced by AGENTS.md. Open: confirm nothing links to them.
- 2026-12-23 kiro [docs]: moved commit and branch rules from AGENTS.md into ikki-git skill; AGENTS.md routes to it. Open: none.
- 2026-12-23 kiro [docs]: ikki-git skill: dropped emoji commit format, co-author rule and deploy note. Open: none.
- 2026-12-23 kiro [docs]: audited agent skills. Removed 18 low-relevance or overlapping skills (public ones included); custom ikki-* skills kept. skills-lock.json synced to the 11 public skills still installed. Open: no custom replacement yet for public zod/drizzle/tanstack/typescript skills.
- 2026-12-23 kiro [docs]: updated public skills to latest upstream (mattpocock/skills @688f28b, citrolabs/ego-lite @2240a0a) via skills update; no local edits. Moved ego-browser learnings to .agents/learnings/ego-browser. Open: Snyk audit flags on domain-modeling (critical), ego-browser (critical), diagnosing-bugs (high), to-tickets (medium); upstream code-review still points to removed /setup-matt-pocock-skills.
- 2026-12-23 kiro [tooling]: removed .omp config and its AGENTS.md section (omp no longer used). Open: .agents/rules/*.md are omp stream rules, still present; decide keep or remove.
- 2026-12-23 kiro [tooling]: removed .agents/rules (omp stream rules), omp no longer used. Open: none.
- 2026-12-24 kiro [docs]: removed skills ikki-web-ui, ikki-db-change, ikki-server-slice and their router rows; they will be rebuilt as on-demand docs. Open: design server skill set.
- 2026-12-24 kiro [docs]: added docs/server (architecture, slice anatomy, coding standards, transactions/cache, RBAC, database, API docs, testing, checklist) and router skill ikki-server; AGENTS.md Server and Database sections now point to them. Open: location service does not stamp createdBy/updatedBy (see iam role service for the pattern).
- 2026-12-24 kiro [docs]: web docs consolidated: one root DESIGN.md (merged with apps/web/DESIGN.md, verified against styles.css), component guide moved to docs/web/09, new docs/web/10-checklist.md, docs 01-05 corrected (bearer token + X-Location-ID, no ?loc= or switch-location, real folder layout); added router skill ikki-web, removed ui-components skill and web note docs. Open: docs/web 03,05,06,08 only spot-checked; PRODUCT.md language note conflicts with AGENTS.md (UI copy Indonesian).
- 2026-12-24 kiro [docs]: aligned PRODUCT.md (UI copy Indonesian, logo note, DESIGN.md authority); removed dangling .scratch references from docs and two code comments; added missing session freshness tier to docs. Web verify 315/315. Open: none.
