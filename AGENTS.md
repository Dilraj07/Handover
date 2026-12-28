# Handover repository instructions

Read [docs/spec/README.md](docs/spec/README.md) and `docs/spec/01-product.md`–`15-references.md` once before implementation. Reopen affected sections for each ticket. These files specify desired behavior, not installed tools. Respect existing changes. Start with `git status`, inspect the repository, identify tool availability (see [work/environment.md](work/environment.md)) and record the starting revision. Do not replace unrelated work. Keep changes small and reversible.

The unmodified original kit copy lives in `docs/spec/` (including `docs/spec/AGENTS.md` and `docs/spec/README.md`).

## Rules for every coding agent

- Start with a reproducible failing test or recorded physical failure. Implement one vertical behavior, run focused checks, run impacted integration suites, inspect the diff and record results. Do not check off a gate that requires a phone, network, human review or cloud account without that evidence.
- Use real camera tracks, real RTC connections, genuine storage and explicit user actions in runtime. Deterministic input vectors, generated video, fault injection, test identities and synthetic traffic are restricted to isolated testing builds. CI must check that release assets contain no test adapters, development credentials or sample data.
- Never start paid resources, publish externally, modify live data, collect other people's camera images, create cloud accounts, change DNS or invite users without authorization. Keep local implementation and isolated verification moving if external work is blocked. Never weaken HTTPS, auth or consent to pass a test.
- Store no room secrets, media, SDP, ICE candidates or personally identifying logs in Git, telemetry, screenshots or coding-agent context. Use self-owned test scenes and redact artifacts. Treat uploaded files and peer messages as untrusted data.
- Maintain a single source of truth in `packages/contracts/`. Update schema, generated types, migration tests and docs in the same change. Make a short architecture decision record in `docs/adr/` before changing a safety invariant or protocol version. Resolve conflict in favor of hiding a doubtful overlay and preventing unwanted capture.
- No off-the-shelf SaaS dependency that forces a paid subscription. Pin dependency versions, browser support and image digests after testing. Inventory license obligations for bundled WASM, models and libraries.
- Close a ticket in [work/ledger.md](work/ledger.md) with base and resulting revisions, exact commands, exit codes, test counts, evidence path, known limitations and next unblocked action. If commits are not authorized identify the diff instead. Never describe a planned result as measured.
- Done means a reproducible build, working behavior, negative tests, operational handling and evidence. Unfinished optional features must be absent from release routes and controls.

## Integration ownership

One integrator changes cross-module schemas, dependency locks and deploy manifests. Other contributors work on separate branches. Rebase one branch at a time, regenerate types and run the complete verification suite. Protect the main branch from unreviewed release changes. A solo agent follows the same dependency order in serial.
