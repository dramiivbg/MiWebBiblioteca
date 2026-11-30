import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(rootDir, '.env');
const ngBin = resolve(rootDir, 'node_modules/@angular/cli/bin/ng.js');

function parseEnv(contents) {
  const result = {};
  for (const rawLine of contents.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const separator = line.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

let env = {};
try {
  env = parseEnv(readFileSync(envPath, 'utf8'));
} catch {
  console.warn('[env] No se encontro .env, se usara User vacio.');
}

const args = process.argv.slice(2);
const command = args[0];

const supportsDefine = command === 'build' || command === 'serve';
if (supportsDefine && env.User !== undefined) {
  args.push('--define', `__APP_USER__=${JSON.stringify(env.User)}`);
}

const child = spawn(process.execPath, [ngBin, ...args], {
  cwd: rootDir,
  stdio: 'inherit',
});

child.on('close', (code) => process.exit(code ?? 0));
child.on('error', (error) => {
  console.error('[env] No se pudo ejecutar Angular CLI:', error);
  process.exit(1);
});
