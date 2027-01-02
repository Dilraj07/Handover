import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const distDir = join(root, 'apps', 'web', 'dist');

const BANNED_PATTERNS = [
  { name: 'TURN secret marker', regex: /TURN_SECRET|TURN_STATIC_AUTH_SECRET/i },
  { name: 'Private key block', regex: /BEGIN [A-Z ]*PRIVATE KEY/ },
  { name: 'Database DSN', regex: /postgres(ql)?:\/\/|DATABASE_URL/i },
  { name: 'Test adapter / fake media flag', regex: /__HANDOVER_TEST__|use-fake-device-for-media-stream|use-fake-ui-for-media-stream/i },
  { name: 'External CDN asset URL', regex: /https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)/i },
  { name: 'Dynamic eval usage', regex: /\beval\s*\(|new\s+Function\s*\(/ },
];

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files.sort();
}

async function main() {
  const info = await stat(distDir).catch(() => null);
  if (!info || !info.isDirectory()) {
    console.error(`FAIL: build output missing at ${distDir}. Run npm run build first.`);
    process.exit(1);
  }

  const files = await collectFiles(distDir);
  for (const required of ['index.html', join('cv', 'opencv.js'), join('cv', 'LICENSE.txt')]) {
    if (!files.includes(join(distDir, required))) {
      console.error(`FAIL: required web asset ${required} is missing. Rebuild the web app.`);
      process.exit(1);
    }
  }

  const failures = [];
  let totalBytes = 0;

  console.log('Release asset manifest:');
  for (const file of files) {
    const buf = await readFile(file);
    totalBytes += buf.byteLength;
    const sha256 = createHash('sha256').update(buf).digest('hex');
    const rel = relative(distDir, file).replace(/\\/g, '/');
    console.log(`  ${rel}  ${buf.byteLength} B  sha256:${sha256.slice(0, 16)}...`);

    if (/\.(html|js|mjs|css|json|svg|txt)$/i.test(file)) {
      const text = buf.toString('utf8');
      for (const rule of BANNED_PATTERNS) {
        if (rule.regex.test(text)) {
          failures.push(`${rel}: matched banned pattern "${rule.name}"`);
        }
      }
    }

    if (file.endsWith('.map')) {
      failures.push(`${rel}: source map leaked into release dist directory`);
    }
  }

  console.log(`Total dist files: ${files.length}, total bytes: ${totalBytes}`);

  if (failures.length > 0) {
    console.error('FAIL: Release asset checks failed:');
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log('PASS: Release asset and privacy checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
