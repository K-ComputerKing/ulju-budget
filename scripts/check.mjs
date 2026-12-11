import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(root, process.argv.slice(2).find(a => !a.startsWith('--')) || '.');
const manifest = JSON.parse(readFileSync(join(root, 'split-manifest.json'), 'utf8'));
const html = readFileSync(join(target, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="\.\/(src\/[^"<>]+)"/g)].map(m=>m[1]);
for (const path of refs) if (!existsSync(join(target,path))) throw Error(`Missing: ${path}`);
for (const entry of manifest.entries) {
  const path = join(target,entry.file);
  if (!refs.includes(entry.file)) throw Error(`Unreferenced: ${entry.file}`);
  if (entry.file.endsWith('.js')) {
    const r = spawnSync(process.execPath,['--check',path],{encoding:'utf8'});
    if (r.status !== 0) throw Error(r.stderr || `Syntax check failed: ${path}`);
  }
  if (process.argv.includes('--baseline')) {
    const hash = createHash('sha256').update(readFileSync(path)).digest('hex');
    if (hash !== entry.fileSha256) throw Error(`Baseline differs: ${entry.file}`);
  }
}
console.log(`Checked ${refs.length} local references and JS syntax (${target}).`);
