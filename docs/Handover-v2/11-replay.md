# 11 | S1 — Save the lesson without keeping the call

## Data flow and consent

A participant requests a tutorial. Show both people exactly what would be stored. Refusal permits continued calls. Do not keep continuous audio, raw video or historic frames. Save accepted action commands, authorized reference crops and plain instructions only. Start recording after mutual agreement. Revoke at any time and discard outstanding unsaved steps. Review every asset again before export or cloud sharing.

1. Create a private local draft in IndexedDB. Photo crop must exclude unnecessary background and private labels. Strip metadata. Apply user redactions before computing the final digest. A changed crop requires remapping local coordinates and retesting registration. If relevant features were removed, request a new approved reference.
2. Select a completed action, confirm the exact reference and text. Store reference bytes and manifest change atomically. Do not show success on quota failure. Keep earlier saved steps intact. A physical layout change requires a fresh approved reference.
3. Reorder, repeat, delete or edit drafts. Store immutable published revisions. Editing forks a new draft. Never modify a revision being replayed. Provide export, delete and permission-revocation prompts. Previously downloaded external files cannot be recalled.
4. Export a versioned archive with manifest.json plus assets/{sha256}.jpg. Initially support 1–50 steps, ≤1 MiB per reference, 1280 maximum edge and 25 MiB total expanded bytes. Keep 3D assets as versioned catalog references rather than importing arbitrary executable content.

## Manifest contract

| Record | Required fields |
|---|---|
| Tutorial | schema=2, id UUID, revision positive, title ≤100 chars, product, variant, ordered steps, asset map |
| Reference | sha256, width, height, bytes, normalized ROI inside saved image, layout name, optional reviewed landmarks |
| Step | stepId UUID, refDigest, action per 09, instruction ≤200 plain chars, completion manual, optional D1 component binding |
| Component binding | assetId, immutable version, content digest, componentId, action constraint version |
| Local consent ledger | scopes, consent times and disclosure revision. Never export room cookies or participant identities. |

Validate JSON before asset decode. Reject unknown versions, paths escaping archive root, duplicate entries, symlinks, unexpected compression, decompressed size overruns, mismatched digests, invalid dimensions, HTML, scriptable SVG and external links. Guard both per-file and cumulative limits while streaming. Commit from quarantine only after the entire package passes. Migration from an old still-only export must preserve it as a still until registration is explicitly revalidated.

## Replay state

Open → model and variant confirmation → show original surface thumbnail → authorize camera or choose still → match and validate → user confirms alignment → play → manual completion. Old geometry never survives a step change. A hand reaching for the target invalidates support temporarily; suppress cue and let the user request repeat. If two controls look similar ask for confirmation. A different variant with swapped buttons must never inherit an unverified press. Provide back, repeat, skip with warning and exit.

Support offline use only with the required app shell, worker and assets already present. Verify by disabling the network after installation. Support private local deletion even while disconnected. Service worker must exclude room, camera and private API responses. Keep saved assets scoped to the signed-in owner or clearly disclosed device-local profile. Disable account switching until private data is isolated.
