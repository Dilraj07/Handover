import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { buildBrowserLoader, readBrowserLoaderLicense } from '../../assets/cv/browser-loader.mjs';

export default defineConfig({
  plugins: [react(), {
    name: 'handover-opencv-asset',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'cv/opencv.js', source: buildBrowserLoader() });
      this.emitFile({ type: 'asset', fileName: 'cv/LICENSE.txt', source: readBrowserLoaderLicense() });
    },
  }],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', ws: true },
      '/healthz': 'http://127.0.0.1:8787',
      '/readyz': 'http://127.0.0.1:8787',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
  },
});
