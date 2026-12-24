---
name: ikki-release
description: "Use when the owner asks to release, deploy, merge dev into main, roll back, or change CI, Fly.io, Cloudflare Pages, Dockerfile or deploy secrets in the Ikki ERP repo."
---

# Ikki release

A push to `main` deploys server and web by itself once CI passes. Do nothing that pushes, merges, deploys, or touches Fly or Cloudflare unless the owner asks in this conversation.

Rules live in `docs/release/`. Read only what your task needs.

| Task                                                              | Read                                   |
| ----------------------------------------------------------------- | -------------------------------------- |
| What CI and deploy run, envs, secrets, changing a workflow        | `docs/release/01-pipeline.md`          |
| Preparing a release, verifying it, rolling back                   | `docs/release/02-release-and-rollback.md` |

Flow: work on `dev`, open a pull request `dev` to `main`, merge after CI is green. Never force-push, never push directly to `main`, never run reset or seed against a deployed database.
