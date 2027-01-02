# ADR 0011 · Verify the v2 hello alongside the still workflow

**Status** Accepted · 2027-01-02

The current still editor uses v1 messages and HVR1. During the migration, preserve the v1 channel for the still editor and add an ordered, reliable `guidance.v2` channel for the handshake only. This transitional choice keeps the editor usable during a failed probe. Revisit channel selection when v2 can also carry the still workflow.

Both builds must opt in and the room must agree on v2 for the current epoch. Only the learner opens the v2 channel. The helper checks the room agreement independently. Both peers send one strictly validated hello with the expected role, current epoch, sequence 1, common capabilities, maximum chunk size and build major. Unexpected data closes only the v2 channel. Teardown and reconnect dispose the channel and cancel capability discovery.

The browser offers an empty feature list until it can execute v2 actions. Enable the browser probe at build time with `VITE_ENABLE_GUIDANCE_V2=true` and the discovery endpoint with `ENABLE_GUIDANCE_V2=true` in an isolated environment. Both switches default to off. The probe runs after the v1 channel opens, leaving media and the still workflow usable during discovery and fallback.
