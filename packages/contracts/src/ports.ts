/**
 * Typed infrastructure ports required by docs/spec/03-stack.md.
 * Concrete implementations live outside React components; each port owns start, stop, and cleanup.
 */

export interface LifecyclePort {
  start(): Promise<void>;
  stop(): Promise<void>;
  cleanup(): void;
}

export interface RoomTransport extends LifecyclePort {
  send(frame: string): void;
}

export interface PeerLink extends LifecyclePort {
  sendControl(message: string): void;
  sendBinary(chunk: ArrayBuffer): void;
}

export interface CapturedStill {
  readonly blob: Blob;
  readonly width: number;
  readonly height: number;
}

export interface CaptureSource extends LifecyclePort {
  getDimensions(): { width: number; height: number } | null;
  captureStill(): Promise<CapturedStill>;
}

export interface Tracker extends LifecyclePort {
  resetReference(): void;
}

export interface StepStore extends LifecyclePort {
  readonly enabled: boolean;
}
