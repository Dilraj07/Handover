# C01 selected-region geometry

The region is expressed in decoded crop pixels. For the handbook’s `[20,10,200,100]` region, the normalized point `(0.5,0.5)` is `(120,60)` in the crop. Applying the known translation `(+12,−5)` yields `(132,55)` in the tracking frame. Fit a 1280 × 720 video inside 400 × 400 CSS pixels with centered contain and the expected display point is `(165,156.25)`.

`npm run test:unit -- packages/geometry/src/index.test.ts` first exited `1` with six passing and two failing cases. The original code treated the region center as the center of the full crop, projected it to `(172,85)` in the tracking frame, and drew a point even for an invalid region. After the fix the same command exited `0` with eight passing cases.

The regression checks valid boundary points, a normalized point outside the region, negative and non-finite offsets, zero area and overflow beyond the decoded crop. The existing 1,000 seeded contain round trips passed with the added DPR 1.25 and swapped source orientation. A renderer test separately checks that an arrow and circle use the same expected CSS target. The full-reference projection is checked alongside the selected-region projection.

This slice verifies projection with deterministic inputs. Live selection, cross-peer frame pairing and tracking under physical camera motion remain open.
