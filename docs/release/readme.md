# Release docs

How code gets from `dev` to a running server and web app. Read before any push to `main`, any deploy, or any change to `.github/workflows/`, `apps/server/Dockerfile`, or `apps/server/fly.toml`.

**Never push to `main` or deploy unless the owner asks in this conversation.** A push to `main` deploys by itself once CI passes.

| File                       | Read it when you are …                                         |
| -------------------------- | -------------------------------------------------------------- |
| `01-pipeline.md`           | tracing what CI and deploy run, or adding an env var or secret |
| `02-release-and-rollback.md` | preparing a release, or recovering from a bad one            |

When code and a doc disagree, the code wins; fix the doc.
