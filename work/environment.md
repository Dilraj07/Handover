# Local Environment Snapshot

Recorded: `2026-12-28`

Per [docs/spec/03-stack.md](../docs/spec/03-stack.md) and [AGENTS.md](../AGENTS.md), tool availability and browser versions are recorded here before starting implementation.

## Operating System

- **OS:** Microsoft Windows 10 Home (`10.0.19045`)

## Installed Tools

| Tool | Observed Version | Relevance |
|---|---|---|
| `git` | `2.47.1.windows.1` | Version control |
| `node` | `v22.14.0` | Web & Worker toolchain |
| `npm` / `npx` | `11.5.2` | Workspace package management |
| `go` | `go1.26.2 windows/amd64` | Optional M3 tutorial library (`services/library`) |
| `docker` | `29.8.0, build 88096ef` | Optional local Postgres / WASM build container |
| `python` | `3.11.9` | Utility / build scripts if needed |

## Desktop Browsers Found

| Browser | Observed Version |
|---|---|
| Google Chrome | `159.0.8154.113` |
| Microsoft Edge | `159.0.4402.78` |

## Not Installed Globally (Install/Pin During Respective Tickets)

| Tool | Ticket | Notes |
|---|---|---|
| `wrangler` | A0 | Add as pinned workspace devDependency for local Worker + Durable Object runs |
| `k6` | A8 / Load | Required only for isolated load testing per `docs/spec/13-operations.md` |
| `tofu` (OpenTofu) | Optional | Required only if extra cloud infrastructure is provisioned beyond Wrangler |

## Unverified Hardware & Network Prerequisites

- **Learner mobile device (Android Chrome):** not recorded yet
- **Trusted HTTPS origin for phone testing:** not configured yet
- **Test scene (textured, flat, unpowered printed panel with no private labels):** not recorded yet
- **TURN relay endpoint:** not configured yet (direct-connect only until verified)
