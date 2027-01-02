# 13 | Cloud and persistence

## Profile A — local private development

Use Wrangler local mode for the actual Worker and Durable Object code. Serve assets and WebSocket route from one trusted origin. Browser-to-browser media uses available ICE paths. Test TURN separately. Temporary tunnels, laptop hosting and localhost are not durable production infrastructure. Private tests may use existing hardware. Record network requirements and verify that no deployed resources are needed for CI.

## Profile B — public release L pilot on a free plan

Use one Cloudflare Worker with static assets, router and SQLite-backed Durable Objects. Each room gets a distinct object. Deploy to a provider-generated HTTPS origin with an isolated staging environment first. Do not buy a custom domain. Keep the asset path for WASM immutable and compare its actual size to current limits. Hibernating sockets should persist membership via attachments and recreate any state on wake. Avoid frequent socket heartbeats that keep the object billable. No frame data in the cloud. TURN, when used, relays encrypted packets and consumes network resources.

1. Verify the account's current free quotas, per-file limit, required billing setup, rollback and relay policy against 19. If activation requires paid billing or overage exposure without a hard stop, leave that dependency off. A direct-only pilot must disclose that some networks will fail.
2. Commit wrangler configuration with separate binding names and migrations per environment. Route /api/v1/* before the app fallback. Dry-run with the pinned CLI, inspect bundle and validate worker compatibility_date. Use wrangler types and wrangler deploy --dry-run against the intended environment configuration.
3. Authenticate interactively for authorized setup, then use a least-privilege scoped deployment token in protected CI. Keep staging and production secrets separate. Verify the generated hostname, allowlisted Origin and HTTPS permissions. Do not log authorization headers.
4. Deploy the exact CI artifact to staging. Run invite race, real phone call, reconnect, freeze transfer, stale arrow and cold-start validation. Simulate quota exhaustion through isolated fault injection. Return a visible unavailable response; do not retry stampedes.
5. Obtain release approval, ship an immutable version and retain the last compatible revision. Roll forward schema first. An old Worker must tolerate new persisted rows. Never remove the room namespace on rollback.
6. Start admission caps conservatively. Track resource use per successful session, rejected sessions and idle sockets. Disable new room creation before exhaustion where counters allow. App admission caps cannot guarantee provider billing caps. Keep the account on genuinely free products if zero spend is mandatory.

## Profile C — optional private tutorial library

Only add this after real users need cross-device storage. Go with net/http, pgx and PostgreSQL. Run with Compose on existing hardware behind a trusted HTTPS reverse proxy. Use a private local volume first and a storage interface for optional S3-compatible object storage. A publicly reachable hosting target and off-host backup are additional dependencies. Keep release L and local replay usable when this service is absent. Never call a local database cloud-hosted.

### Storage model

Use UUIDs, timestamptz, foreign keys, unique constraints and migration tests. Keep separate DB roles for app, migrator and backups. Tables:

- users(id, provider, subject, created_at), unique(provider,subject). Use established OIDC login with Authorization Code and PKCE, server-managed session, exact redirects and protected state. No ad hoc password manager.
- tutorials(id, owner_id, title, current_rev, deleted_at). Owner index includes active records.
- revisions(tutorial_id, rev, manifest_json, manifest_digest, created_at), primary key(tutorial_id,rev). Immutable.
- assets(id, owner_id, sha256, object_key, size_bytes, state, created_at), unique(owner_id,sha256). Deduplicate within owner only. Random private object keys.
- revision_assets(tutorial_id,rev,asset_id) with composite revision FK. Enforce ownership in transaction.
- grants(id,tutorial_id,recipient_id,access,expires_at,revoked_at). Read-only in v1. Validate authorization on every manifest and blob fetch.
- operations(owner_id,idempotency_key,body_hash,result,expires_at), unique owner/key. Same key with changed body returns 409.
- jobs(id,kind,dedupe_key,status,available_at,attempts,lease_until,lease_token,last_error_code). Partial indexes for ready and expired jobs. No plaintext private data in logs.

### API and transactions

POST /library/v1/uploads reserves an owner-scoped upload. PUT bytes through authenticated bounded streaming. Decode, check pixel size, re-encode and verify the final digest. If re-encoding changes bytes, return canonical digest and require a new reviewed manifest. POST /tutorials creates an empty draft. POST /tutorials/{id}/revisions uses Idempotency-Key and If-Match. In one transaction lock the tutorial row, verify ownership, current revision and every available asset, append revision, update pointer, record response and enqueue derivative tasks. Return 201 with ETag. Stale version gets 412 and a reload option. Concurrent retries must create one revision. Cancel orphaned uploads after 24 hours.

GET /tutorials/{id}/revisions/{rev} and GET /assets/{id} require active owner or grant. Never rely on the object ID alone. POST /tutorials/{id}/grants allows an owner to share with a named authenticated recipient after preview. DELETE grant revokes reads immediately. DELETE tutorial sets a tombstone and removes live access synchronously, then deletes unreferenced assets within the stated retention window. Access checks precede cache reads. Private responses use no-store. Existing downloaded copies are outside the system's control.

Claim jobs using FOR UPDATE SKIP LOCKED in short transactions. Renew 60-second leases every 20 seconds. Commit results only with the current lease token. Retry with jitter at 1, 5, 30 and 120 minutes then quarantine. Alert on oldest queued job and deletion deadline. Kill a worker after blob write and before DB commit. Verify retry cannot duplicate visible assets. Use SQL jobs until measured throughput or independent replay consumers justify a broker. Kafka is unnecessary for two-peer drawing.

### Infrastructure as code

Choose one owner for each resource. Wrangler owns Worker and room migrations. Use OpenTofu only for additional supported resources when required. Pin provider versions, inspect plan, store sensitive state privately and never run auto-approve on live infrastructure. Verify drift in CI without credentials in forked builds.
