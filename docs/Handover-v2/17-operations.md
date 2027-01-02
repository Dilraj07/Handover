# 17 | Production hardening and operations

## CI pipeline

1. Pull requests run dependency lock validation, formatting, lint, strict type checks, secret scan, schema generation drift checks, unit and integration tests. Use isolated ephemeral storage. No deployment secrets for forks.
2. Build the pinned WASM and web bundle or verify pinned artifacts by digest. Run production-like e2e including real WebRTC in test browsers. Store sanitized reports, SBOM, licenses, bundle sizes and SHA-256 checksums. Make test asset leakage a hard failure.
3. Promote the same artifact to authorized staging. Run browser and physical smoke gates from 15. A browser engine update reopens critical compatibility checks. Record exact versions. Protect release approvals and never rebuild a different artifact silently.
4. Apply additive changes first. Keep v1 and previous client compatibility through active room expiry. Use immutable asset URLs and short-lived HTML caching. Maintain a tested previous build. Roll out to a small allowed group, then broader users only after reviewing logs, privacy and quota consumption.
5. For a schema change ship a reader aware of both formats, migrate in bounded batches, verify counts and allow older sessions to drain before removal. Never downgrade durable state destructively to roll back code.

## What to measure

| Signal | Source and dimensions | Response |
|---|---|---|
| Admission failures and room creation | Worker by coarse status | Investigate abuse, clock, cookies or provider limits. |
| Approved to ready latency | Browser monotonic duration by release and support tier | Split capture, signaling and ICE time. |
| ICE failures and relay share | Peer stats with only connection category | Check credentials, transport reachability and relay budget. |
| Selection acquisition duration, rejected chunks and ack RTT | Peer protocol counters | Check backpressure, digest, cap and stale epochs. |
| Tracking fps, input age, loss transitions and worker restarts | Client aggregates with opt-in | Disable unreliable tracking tier if needed. |
| Quota use and request failures | Provider counters | Stop new admissions before limits where feasible. |
| Job age, retries, DB pool waits and deletion backlog | Optional Go service | Scale only the measured bottleneck. |

Use OpenTelemetry in Go for HTTP, SQL and job spans. Export locally via collector to Prometheus/Grafana and a trace backend if needed. Cloud Worker telemetry can stay in provider tooling. Do not fake end-to-end tracing across encrypted peer traffic. Browser aggregate telemetry must be optional, bounded and visibly documented. No raw points, IDs, URLs, bodies, images or room labels. During a small pilot review every failure. At larger volume alert on sustained join failure >5% over at least 20 attempts in 15 minutes, p95 setup >10 seconds or any privacy incident. Add a quota alert before 70% of actual limits. Record who receives it.

## Load and scaling

Run k6 against isolated local or approved private staging only. Require ALLOW_LOAD_TEST=true plus an explicit allowlisted nonproduction URL. No load against public TURN infrastructure. Exercise real create, redeem, approve, upgrade, message exchange, heartbeat and close paths with valid state. Keep test sessions isolated. Warm up with 5 pairs for 2 minutes, then 10, 25 and 50 simultaneous rooms for 5 minutes each if within agreed resource budgets. Run 30 minutes at the last stable level. Abort on 5xx above 2%, runaway allocation, quota guard or impact outside staging. Report sample count, error breakdown, p95 and p99, CPU, memory and cost per room. Rate-limit exceptions must remain staging-only and be documented.

WebSocket load is not a media benchmark. Separately run a bounded browser cohort of real RTC calls. Profile browser CPU and relay bandwidth. Estimate one-way relayed egress as outbound bits/s × seconds ÷ 8; sum media directions and add measured overhead. Verify provider accounting. Room objects already shard by room ID. Keep the signaling service off the video path. Scale the library independently using bounded worker pools and DB connection budgets. Measure queue age and disk. Never push frame-by-frame tracking to the cloud by default.

## Incident cards

- **Camera still active after end**: stop release, show immediate browser/site permission revocation guidance, reproduce across page lifecycle events, inspect surviving tracks and close duplicate controllers. Ship only after T02 passes.
- **Marker on wrong object**: disable live projection on affected build. Permit clearly labeled still mode. Capture a reproduction with consent using a non-sensitive surface. Add a negative test, fix ambiguity and repeat held-out evaluation.
- **Calls fail outside Wi-Fi**: check candidate type, short-lived credential expiry, TLS and relay transport. Test forced relay. Mark direct-connect limitation. Do not log candidate strings or relax origin checks.
- **Stale clients after deploy**: pin protocol negotiation, reject incompatible majors with a refresh prompt outside active calls. Roll back Worker and matching asset manifest. Verify joining and cleanup with fresh and previous clients.
- **Quota exhaustion**: stop new admissions, preserve local End, expose retry timing, do not auto-upgrade billing. Review rate counters before restoring.
- **Data exposure**: disable affected access, revoke secrets and grants, restrict evidence, identify scope and involve the operator for applicable reporting. Do not redistribute sensitive incident material.

## Optional library recovery

Set an initial target of ≤24 hours data loss and ≤4 hours restore time for saved content only. Do not promise until measured. Nightly encrypted backup of PostgreSQL plus matching immutable asset manifest to a separate approved device. Keep seven daily backups with a documented deletion policy. Record checksums and protect keys separately. Monthly restore to isolated empty storage. Apply migrations, reapply the deletion/revocation ledger, check assets and authorization, replay a consented test tutorial and measure duration. Do not expose restored data if deletion state cannot be verified. Live rooms intentionally expire rather than restore into open calls.

## Rollout sequence for an existing installation

Record v1 asset and API versions before deploying additive signaling changes. Test both mixed-client directions. Start with internal pairs, then a small consenting cohort. Pin assignment per room so both members receive compatible settings. Keep a server-side switch that clients check at join and during capability changes. When a wrong-location incident occurs, disable live projection immediately, expire affected anchors, preserve the call and instruct the helper to switch to the labeled still flow. Verify the disable path with two existing connections and one new connection. If signaling is unreachable, the client must locally suspend guidance. Do not wipe stored tutorials or change live schemas to roll back rendering.

Measure actual relay costs separately. Example planning arithmetic only: 1.5 megabits/s sent for one hour is 675 decimal MB before overhead. Sum each outbound relayed direction and use the provider's billed unit. Simulated socket pairs never establish actual relay utilization. Record peak concurrency, actual relayed minutes, hosting caps, cost ceiling and observed operating expense before extending the pilot.
