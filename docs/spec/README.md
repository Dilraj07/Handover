# Handover | Build and release manual

**The outcome** — A learner opens a link on a phone, approves a remote helper and shows a printed control panel. The helper points out a specific control. The learner moves the phone and sees the arrow remain attached to that control. If the surface disappears the overlay disappears. Later, a saved step can guide someone looking at another copy of the same panel.

This is an implementation specification for a new repository. Its thresholds are proposed gates. No software, measured performance, platform support or deployment is claimed. No sample session should appear in the product.

## First 15 minutes

1. Extract this folder. Use it as the project root or place AGENTS.md at the root of an empty repository and keep the other files beside it. Inspect existing instructions before merging into an existing project.
2. Read 01 for scope. Paste the kickoff from 02 into your coding agent with the repository open. Give it this whole folder. The combined handbook is an alternative reading copy.
3. Identify a phone, a computer, a textured flat object and a way to serve trusted HTTPS. Use a real, unplugged device with printed controls, a printed game board or two identical printed instruction sheets. Avoid labels with private details.
4. Run the risk experiments before committing to the full build. The two biggest unknowns are browser camera performance and spatial drift. Do not build accounts, dashboards or a tutorial marketplace first.
5. Use 14 as your evidence register. Send the next agent the last verified commit, ticket and failed evidence, not just a request to continue.

## Navigation

- [01 — Product and MVP](01-product.md) • visible behavior, screens, exclusions
- [02 — Agent work orders](02-agents.md) • tickets, dependencies, handoffs
- [03 — Toolchain and repository](03-stack.md) • tools, setup and commands
- [04 — Rooms and signaling](04-rooms.md) • endpoints, membership, reconnection
- [05 — Real-time media](05-media.md) • WebRTC, ICE, relays and recovery
- [06 — Peer protocol](06-protocol.md) • binary capture, drawing and synchronization
- [07 — Spatial tracking](07-tracking.md) • coordinates, algorithms and lost tracking
- [08 — Client implementation](08-client.md) • screens, state, accessibility, cleanup
- [09 — Tutorials and Ghost Hands](09-tutorials.md) • recording, alignment and extension gates
- [10 — Cloud and storage](10-cloud.md) • deployment profiles, Go, SQL and jobs
- [11 — Privacy and hardening](11-trust.md) • threat model and abuse controls
- [12 — Verification](12-tests.md) • automated tests, hardware lab, scoring
- [13 — Operations](13-operations.md) • observability, load, release and rollback
- [14 — Evidence and sign-off](14-evidence.md) • acceptance and handoffs
- [15 — Reference desk](15-references.md) • primary documentation and decisions

## The important separation

Video shows the helper what is happening. A numbered, immutable image tells both peers what a coordinate means. The learner's computer vision estimates where that image is now. A cloud room handles admission and connection setup. It never needs to interpret pixels. Tutorial persistence is optional and requires a separate decision to save.
