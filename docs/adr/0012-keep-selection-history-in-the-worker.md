# ADR 0012 · Keep selection history in the vision worker

**Status** Accepted · 2027-01-02

Retain selection history only in the learner’s vision worker. It must be explicitly started with the current epoch, source and geometry identity, and a new local history ID. Retain grayscale frames at up to 15 Hz, with a 480-pixel long edge and limits of two seconds, 30 frames and 10 MiB. Worker responses describe acceptance and resource use. Pixel buffers stay inside the worker.

Each frame carries a same-browser monotonic capture timestamp expressed as `performance.timeOrigin + performance.now()`. The worker uses the same representation for age checks. Media time is optional provenance. Neither clock is a shared frame identifier across the call.

Zero owned pixel buffers when they age out, get evicted or are cleared. Close input bitmaps after processing. A reset or decoded dimension change invalidates the current history ID. Future capture wiring must stop history on pause, stop, source replacement and consent withdrawal. The workspace has no route that starts history yet. Frame matching, disclosure and user opt-in precede enabling live selection.
