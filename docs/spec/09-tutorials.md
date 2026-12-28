# 09 | Saved guidance and skill transfer

## M2 recording pipeline

Record approved stills and step actions only. No continuous call recording. Start with learner-owned files. Require both people to accept a clear explanation of what will be saved and shared. Show recording state to both, allow stop at any time. Denial keeps live support working. Allow cropping and redaction before saving; recalculate reference features after redaction and transform coordinates to the saved crop. If the target or required landmarks are removed, require recapture. Show the exact saved version for approval.

1. Create local draft on explicit Start tutorial. Choose product model, surface name and revision. Never capture serial labels, passwords or faces intentionally.
2. Save the accepted reference once by digest. Helper adds a short plain-text instruction and arrow. Learner reviews the exact step and chooses Save step or Discard. Store only the final accepted action. A new physical configuration requires a new verified capture.
3. Save assets and manifest transactionally in IndexedDB. Handle quota errors with an unsaved warning, export option and retry. Never show Saved before commit. Reopening the browser must load the same step order.
4. Publish an immutable local revision. Editing forks a draft from that revision. Support review, reorder, delete and preview. Before export show every included asset and require consent for distribution. A downloaded copy cannot be remotely revoked.
5. Package a manifest and JPEG files as a portable archive. Schema fields below are mandatory. Bound compressed and expanded input, number of files and decoded pixels. Reject traversal, duplicate names, links, HTML, unsupported versions, external URLs, executable payloads, unknown MIME and digest mismatch. No scriptable SVG or arbitrary markup. Parse into isolated temporary storage and commit only after full validation.

| Entity | Fields and constraints |
|---|---|
| Manifest | format=handover, version=1, tutorialId UUID, revision positive integer, title ≤100 chars, model and variant ≤100, ordered steps 1–50, assets by SHA-256 |
| Asset | path assets/{digest}.jpg, width, height, byteCount, digest; ≤1 MiB each; total uncompressed ≤25 MiB including manifest |
| Step | stepId UUID, refDigest, normalized corners TL TR BR BL, optional arrow tail/tip, instruction 1–400 plain characters, completion=manual |
| Consent | scope local or export, accepted time and version of disclosure; keep session credentials and identities out of exports |

## Replay on another copy

Show model and label comparison, require the user to confirm the same variant and surface. Request camera permission locally. Compute ORB features anew from saved pixels and acquire with 07. Show a reference thumbnail beside the live panel before accepting. If alignment is ambiguous use the four-corner confirmation tool and recheck local landmarks. Never project when a near-identical variant has a different target layout. Require manual confirmation before advancing. Changing surface makes the old transform invalid. Support back, repeat, skip with explicit warning and end. Without live lock offer the saved still as clearly labeled reference only.

Test two independently printed copies at different scales, one wrong revision with two labels swapped, one mirrored page, cropped panel, glare and partial occlusion. The second phone must replay the exported file with the original helper offline. Score withheld scenes separately. Correct alignment is not proof that a step has been physically completed.

## M4 experimental Ghost Hands

Use two reference mats with four clearly distinguishable ordered corners. Obtain explicit helper camera permission. Run the pinned MediaPipe hand model locally in a separate worker. Register each tabletop independently. Project the helper's 2D wrist and fingertip coordinates into normalized table coordinates using the inverse expert transform and then into the learner image with its forward transform. Only points near the plane are meaningful. A raised hand produces parallax. Label the result approximate, use a fading fingertip path before attempting a full skeleton, and avoid claims of depth or force.

Use a separate unordered channel with maxRetransmits 0. Transmit normalized x/y, handedness, gesture state, sequence and anchor ID at most 15 Hz. Drop stale sequence numbers and packets with unknown anchors. Clear after 200 ms without updates. Distinguish left and right hands and unmirror before transformation. Test contact traces against known printed paths. Reject crossed or lost hands and hide on either mat losing registration. Do not ship in M1–M3, and never instruct dangerous maneuvers.
