#!/usr/bin/env node
// Regenera a lista de pré-cache e a versão do service-worker.js.
// Rode sempre que alterar qualquer arquivo do app:  node tools/update-sw.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const INCLUDE_DIRS = ['css', 'js', 'assets/fonts', 'assets/icons'];
const INCLUDE_FILES = ['index.html', 'manifest.json'];
const SKIP = /(^|\/)\.|\.md$/; // ocultos e documentação

const walk = dir => readdirSync(join(root, dir)).flatMap(name => {
  const rel = `${dir}/${name}`;
  if (SKIP.test(rel)) return [];
  return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
});

const files = [...INCLUDE_FILES, ...INCLUDE_DIRS.flatMap(walk)].sort();
const hash = createHash('sha256');
for (const f of files) { hash.update(f); hash.update(readFileSync(join(root, f))); }
const version = hash.digest('hex').slice(0, 10);

const list = ['./', ...files].map(f => `  '${f === './' ? f : './' + f}'`).join(',\n');
const block = `// <generated:start> — não edite; rode: node tools/update-sw.mjs\nconst VERSION = '${version}';\nconst PRECACHE = [\n${list}\n];\n// <generated:end>`;

const swPath = join(root, 'service-worker.js');
const sw = readFileSync(swPath, 'utf8');
const next = sw.replace(/\/\/ <generated:start>[\s\S]*?\/\/ <generated:end>/, block);
if (next === sw) console.log(`service-worker.js já está na versão ${version} (${files.length} arquivos).`);
else { writeFileSync(swPath, next); console.log(`service-worker.js atualizado: versão ${version}, ${files.length} arquivos no pré-cache.`); }
