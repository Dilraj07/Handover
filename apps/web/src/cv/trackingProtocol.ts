import type { FrameHistoryScope, FrameProvenance } from './frameHistory.js';
import type { InitReferenceResult } from './opencvTracker.js';
import type { TrackingResult } from './trackerCore.js';

export type TrackerWorkerRequest =
  | { readonly type: 'init'; readonly scriptUrl: string }
  | {
      readonly type: 'reference';
      readonly refId: string;
      readonly bitmap: ImageBitmap;
      readonly refWidthR: number;
      readonly refHeightR: number;
      readonly cornersNormalized: readonly (readonly [number, number])[];
    }
  | {
      readonly type: 'frame';
      readonly bitmap: ImageBitmap;
      readonly frameId: number;
      readonly epoch: number;
      readonly refId: string;
      readonly generation: number;
      readonly capturedAt: number;
      readonly markTargets: readonly (readonly [number, number])[];
    }
  | { readonly type: 'tip'; readonly tip: readonly [number, number] | null }
  | { readonly type: 'history.start'; readonly scope: FrameHistoryScope }
  | ({ readonly type: 'history.frame'; readonly bitmap: ImageBitmap } & FrameProvenance)
  | { readonly type: 'history.clear' | 'history.status'; readonly historyId: number }
  | { readonly type: 'clear' }
  | { readonly type: 'dispose' };

export type TrackerWorkerResponse =
  | { readonly type: 'ready' }
  | { readonly type: 'error'; readonly message: string }
  | { readonly type: 'ref_ready'; readonly refId: string; readonly info: InitReferenceResult }
  | { readonly type: 'ref_rejected'; readonly refId: string; readonly info: InitReferenceResult }
  | {
      readonly type: 'history.state';
      readonly historyId: number;
      readonly accepted: boolean;
      readonly frameCount: number;
      readonly retainedBytes: number;
      readonly latestFrameId: number | null;
      readonly completedFrameId?: number;
      readonly cleared?: true;
    }
  | { readonly type: 'frame_result'; readonly result: TrackingResult };
