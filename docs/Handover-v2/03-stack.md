# 03 | Tools, setup and wiring

## Tool ownership

| Component | Recommended tool | Why and interface |
|---|---|---|
| Phone and desktop UI | React, Vite, strict TypeScript | DOM controls, HTML video and transparent Canvas 2D. No 3D dependency for arrows. |
| Runtime contracts | Zod plus exported JSON Schema | Reject unknown properties and nonfinite numbers. Share schemas across client and Worker. |
| Connection | Browser RTCPeerConnection | Media tracks and ordered reliable data channel. No media transcode service. |
| Signaling | Cloudflare Worker and SQLite-backed Durable Object per room | One serialized authority for two members. Run locally with Wrangler. |
| Vision | OpenCV.js WASM in dedicated Web Worker | Perspective geometry and optical flow with bounded frame queue. Self-host the build. |
| Local tutorial store | IndexedDB | Transactional manifest and reference blobs. Export for portability. |
| Optional cloud library | Go, pgx, PostgreSQL, filesystem or private S3-compatible store | Versioning, authorization, background jobs and deletion. |
| Verification | Vitest, Playwright, axe-core, Go tests, k6 | Math, browser flows, accessibility, server correctness and bounded load. |
| Operations | Wrangler, Compose, OpenTofu where supported, OpenTelemetry | Reproducible local stack, cloud deployment and redacted measurements. |

## Logical modules to map to existing code

    apps/web/src/{routes,media,rtc,draw,cv,storage}
    apps/signal/src/{entry,room,limits}
    packages/{contracts,geometry,session}
    assets/cv/                 pinned build recipe, integrity and notices
    services/library/{cmd,internal,migrations}
    deploy/{local,cloud,observability}
    tests/{e2e,vision,fixtures,load,fault}
    docs/{adr,runbooks}
    work/handover-v2/ledger.md

Keep the WebRTC transport independent of React. Use typed ports for RoomTransport, PeerLink, CaptureSource, Tracker and StepStore. Each owns start, stop and cleanup. A single session controller translates callbacks to reducer events. The browser never receives database credentials or a provider API key.

## Gap-fill sequence after R0, only for missing infrastructure

1. Inspect Node, npm, Git and browser versions. Prefer the existing supported Node LTS compatible with Vite and Wrangler, commit .node-version, packageManager and package-lock.json. Pin the compiler and WASM builder container. Record browser versions in work/environment.md. For G1 add go.mod, go.sum and Compose image digests.
2. Use the existing workspace, framework and package manager. For a new signal adapter use an ES module Worker. Use /api/v1 and the room socket path in 04. The Worker routes these paths before serving built static assets. Client-side routing must not swallow API errors.
3. Configure one origin in development. First build web, then run Wrangler locally with the static asset directory pointing to web/dist and a local Durable Object namespace. Vite hot reload may proxy both HTTP and WebSocket paths. Confirm production-like single-origin behavior in e2e.
4. Bind ROOMS to exported Room class. Declare a new_sqlite_classes migration for first deployment. Keep local, staging and production namespaces separate. Generate platform bindings using Wrangler types. Never point CI at live storage.
5. For phones use an approved HTTPS staging URL or a development certificate issued by an already trusted local CA with the correct host name. Plain HTTP on a LAN IP is insufficient. Do not bypass certificate errors. Use localhost for single-machine automation.
6. Self-host versioned WASM, JS loader and any optional models, using correct MIME types including application/wasm. Record hashes. Start with single-threaded SIMD where supported plus scalar fallback. Verify no CDN dependency after load.
7. Provide health endpoints /healthz for process status and /readyz for required configuration. No secret values. A successful probe does not imply working media. Add a pair-and-exchange synthetic check on isolated staging.

## Commands the implementation must provide

Map these example commands to existing equivalents in the audit and add missing scripts without replacing compatible tools. They cannot be executed against the documentation alone.

    npm ci
    npm run check             # lint, strict types, schema drift and unit tests
    npm run build             # contracts then web and Worker dry build
    npm run dev               # local signaling + assets, report origin
    npm run test:rooms        # real local room binding and WebSockets
    npm run test:vision       # actual WASM in browser worker
    npm run test:e2e          # fresh accounts/rooms in isolated browsers
    npm run test:release      # production asset and privacy assertions
    npm run verify            # all checks above except dev
    npm run deploy:staging    # authorized environment only

G1 adds make library-up, migrate, library-test, backup, restore-check and library-down. Down preserves data. Never reset a database implicitly.

## Configuration

Nonsecrets include APP_ORIGIN, ENVIRONMENT, PROTOCOL_VERSION, INVITE_TTL_SEC=600, ROOM_TTL_SEC=3600, MAX_REF_BYTES=1048576 and ENABLE_LIBRARY=false. Validate URLs and bounds at startup. Keep TURN issuer secrets, session signing material if used, database DSN and storage credentials server-only. Use local ignored .dev.vars and provider secret bindings. Only public build flags may enter web assets. Missing TURN means explicitly limited connectivity. Missing library config disables the feature with no misleading Saved indicator.
