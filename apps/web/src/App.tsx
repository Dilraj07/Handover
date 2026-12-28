import { useEffect, useState } from 'react';
import {
  HealthzResponseSchema,
  ReadyzResponseSchema,
  type HealthzResponse,
  type ReadyzResponse,
} from '@handover/contracts';
import { detectCapabilities } from './capabilities.js';

type ServiceState =
  | { kind: 'loading' }
  | { kind: 'ok'; health: HealthzResponse; ready: ReadyzResponse }
  | { kind: 'error'; message: string };

export function App() {
  const [service, setService] = useState<ServiceState>({ kind: 'loading' });
  const capabilities = detectCapabilities(globalThis);

  useEffect(() => {
    const controller = new AbortController();

    async function probe(): Promise<void> {
      try {
        const [healthRes, readyRes] = await Promise.all([
          fetch('/healthz', { signal: controller.signal }),
          fetch('/readyz', { signal: controller.signal }),
        ]);

        const healthJson: unknown = await healthRes.json();
        const readyJson: unknown = await readyRes.json();

        const health = HealthzResponseSchema.parse(healthJson);
        const ready = ReadyzResponseSchema.parse(readyJson);
        setService({ kind: 'ok', health, ready });
      } catch (err) {
        if (controller.signal.aborted) return;
        setService({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Unable to reach signaling service',
        });
      }
    }

    void probe();
    return () => controller.abort();
  }, []);

  return (
    <main className="shell">
      <header>
        <h1>Handover</h1>
        <p className="subtitle">Anchored remote visual guidance for printed planar surfaces</p>
      </header>

      <section className="notice" aria-label="Build status">
        <strong>Foundation build (A0):</strong> Workspace, contracts, signaling health probes, and
        single-origin asset routing are wired. Camera capture, room pairing, WebRTC calling, and
        OpenCV tracking are not active yet. No sample sessions are included.
      </section>

      <section className="card" aria-labelledby="caps-heading">
        <h2 id="caps-heading">Browser capabilities (read-only check)</h2>
        <dl>
          <dt>Secure context</dt>
          <dd className={capabilities.secureContext ? 'status-ok' : 'status-err'}>
            {capabilities.secureContext
              ? 'Available'
              : 'Missing (HTTPS or localhost required for camera)'}
          </dd>
          <dt>Camera API</dt>
          <dd className={capabilities.mediaDevices ? 'status-ok' : 'status-err'}>
            {capabilities.mediaDevices ? 'Available (not requested yet)' : 'Unavailable'}
          </dd>
          <dt>WebRTC</dt>
          <dd className={capabilities.webRtc ? 'status-ok' : 'status-err'}>
            {capabilities.webRtc ? 'Available' : 'Unavailable'}
          </dd>
          <dt>WebAssembly</dt>
          <dd className={capabilities.webAssembly ? 'status-ok' : 'status-err'}>
            {capabilities.webAssembly ? 'Available' : 'Unavailable'}
          </dd>
          <dt>Web Workers</dt>
          <dd className={capabilities.worker ? 'status-ok' : 'status-err'}>
            {capabilities.worker ? 'Available' : 'Unavailable'}
          </dd>
        </dl>
      </section>

      <section className="card" aria-labelledby="service-heading">
        <h2 id="service-heading">Signaling service status</h2>
        {service.kind === 'loading' && <p>Checking /healthz and /readyz...</p>}
        {service.kind === 'error' && (
          <p className="status-err" role="alert">
            Unreachable: {service.message}
          </p>
        )}
        {service.kind === 'ok' && (
          <dl>
            <dt>Process</dt>
            <dd className="status-ok">
              {service.health.status} ({service.health.environment}, protocol v
              {service.health.protocolVersion})
            </dd>
            <dt>Readiness</dt>
            <dd className={service.ready.status === 'ready' ? 'status-ok' : 'status-err'}>
              {service.ready.status}
            </dd>
            <dt>Rooms binding</dt>
            <dd>{service.ready.checks.roomsBinding}</dd>
            <dt>TURN relay</dt>
            <dd>{service.ready.checks.turn}</dd>
            <dt>Tutorial library</dt>
            <dd>{service.ready.checks.library}</dd>
          </dl>
        )}
      </section>

      <section className="card" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Privacy defaults</h2>
        <p>
          Camera and microphone permissions are never requested until you explicitly start or join a
          session. Nothing is recorded by default, and live video never passes through the signaling
          service.
        </p>
      </section>
    </main>
  );
}
