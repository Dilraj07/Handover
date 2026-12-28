import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { AppConfigSchema } from './config.js';
import { ErrorEnvelopeSchema, HealthzResponseSchema, ReadyzResponseSchema } from './health.js';

const pkgRoot = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(pkgRoot, 'schemas');
const checkOnly = process.argv.includes('--check');

const TARGETS = [
  { name: 'app-config.schema.json', schema: AppConfigSchema },
  { name: 'healthz-response.schema.json', schema: HealthzResponseSchema },
  { name: 'readyz-response.schema.json', schema: ReadyzResponseSchema },
  { name: 'error-envelope.schema.json', schema: ErrorEnvelopeSchema },
] as const;

async function main(): Promise<void> {
  await mkdir(outDir, { recursive: true });
  let drifted = false;

  for (const target of TARGETS) {
    const jsonSchema = z.toJSONSchema(target.schema, {
      target: 'draft-2020-12',
      io: 'input',
    });
    const content = JSON.stringify(jsonSchema, null, 2) + '\n';
    const filePath = join(outDir, target.name);

    if (checkOnly) {
      const existing = await readFile(filePath, 'utf8').catch(() => null);
      if (existing !== content) {
        console.error(`DRIFT: ${target.name} differs from Zod schema. Run npm run contracts:gen.`);
        drifted = true;
      }
    } else {
      await writeFile(filePath, content, 'utf8');
      console.log(`WROTE: schemas/${target.name}`);
    }
  }

  if (checkOnly) {
    if (drifted) process.exit(1);
    console.log(`PASS: ${TARGETS.length} contract JSON Schemas match Zod definitions.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
