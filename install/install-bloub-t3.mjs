#!/usr/bin/env node
/**
 * Instala la capa Bloub sobre un frontend personalizado de T3 Code.
 * No modifica el frontend empaquetado de T3: extrae una copia del cliente
 * web a una carpeta propia, copia el runtime de Bloub y parchea index.html.
 *
 * Uso:
 *   node install/install-bloub-t3.mjs
 *   node install/install-bloub-t3.mjs --target "C:/ruta/custom-frontend" --asar "C:/ruta/server.asar" --force-extract
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const runtimeDir = path.join(repoRoot, 'runtime');

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}
const hasFlag = (name) => process.argv.includes(`--${name}`);

const home = os.homedir();
const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
const target = path.resolve(arg('target', path.join(home, '.t3', 'custom-frontends', 'bloub')));
const asarCandidate = arg('asar', null);
const defaultAsars = [
  path.join(localAppData, 'Programs', 't3code', 'resources', 'server.asar'),
  '/Applications/T3 Code.app/Contents/Resources/server.asar',
  '/opt/T3 Code/resources/server.asar'
];
const asar = asarCandidate || defaultAsars.find((p) => fs.existsSync(p));
const forceExtract = hasFlag('force-extract');

function extractClientFromAsar(asarPath, outDir) {
  const fd = fs.openSync(asarPath, 'r');
  const head = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 16, 0);
  const headerPickleSize = head.readUInt32LE(4);
  const payloadLen = head.readUInt32LE(12);
  const jsonBuf = Buffer.alloc(payloadLen);
  fs.readSync(fd, jsonBuf, 0, payloadLen, 16);
  const header = JSON.parse(jsonBuf.toString('utf8'));
  const base = 8 + headerPickleSize;
  const files = [];
  (function walk(node, prefix) {
    for (const [name, value] of Object.entries(node.files || {})) {
      const p = prefix ? `${prefix}/${name}` : name;
      if (value.files) walk(value, p);
      else files.push({ path: p, size: value.size, offset: Number(value.offset), unpacked: value.unpacked });
    }
  })(header, '');

  const prefix = 'apps/server/dist/client/';
  const selected = files.filter((f) => f.path.startsWith(prefix));
  if (selected.length === 0) throw new Error('No se encontró apps/server/dist/client en server.asar');
  const unpackedRoot = asarPath.replace(/\.asar$/, '.asar.unpacked');
  let extracted = 0;
  for (const f of selected) {
    const out = path.join(outDir, f.path.slice(prefix.length));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    if (f.unpacked && fs.existsSync(path.join(unpackedRoot, f.path))) {
      fs.copyFileSync(path.join(unpackedRoot, f.path), out);
    } else {
      const buf = Buffer.alloc(f.size);
      fs.readSync(fd, buf, 0, f.size, base + f.offset);
      fs.writeFileSync(out, buf);
    }
    extracted += 1;
  }
  fs.closeSync(fd);
  return extracted;
}

function copyRuntime(source, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of ['bloub.js', 'bloub-engine.js', 'bloub-chat.css', 'lilypad-pond.css']) {
    fs.copyFileSync(path.join(source, name), path.join(dest, name));
  }
  const facesSrc = path.join(source, 'project-faces');
  const facesDest = path.join(dest, 'project-faces');
  fs.mkdirSync(facesDest, { recursive: true });
  for (const name of fs.readdirSync(facesSrc)) {
    if (name.toLowerCase().endsWith('.svg')) fs.copyFileSync(path.join(facesSrc, name), path.join(facesDest, name));
  }
}

function patchIndex(indexPath) {
  let html = fs.readFileSync(indexPath, 'utf8');
  const headLinks = [
    ['bloub-chat.css', '<link rel="stylesheet" href="/bloub-chat.css" />'],
    ['lilypad-pond.css', '<link rel="stylesheet" href="/lilypad-pond.css" />']
  ];
  for (const [needle, tag] of headLinks) {
    if (html.includes(needle)) continue;
    html = html.replace('</head>', `    ${tag}\n  </head>`);
  }
  const bodyScripts = [
    ['bloub-engine.js', '<script defer src="/bloub-engine.js"></script>'],
    ['bloub.js', '<script defer src="/bloub.js"></script>']
  ];
  for (const [needle, tag] of bodyScripts) {
    if (html.includes(needle)) continue;
    html = html.replace('</body>', `    ${tag}\n  </body>`);
  }
  fs.writeFileSync(indexPath, html);
}

fs.mkdirSync(target, { recursive: true });
const indexPath = path.join(target, 'index.html');
const needExtract = !fs.existsSync(indexPath) || forceExtract;
if (needExtract) {
  if (!asar || !fs.existsSync(asar)) {
    console.error('No se encontró server.asar de T3 Code. Pasá --asar "ruta/a/server.asar".');
    process.exit(1);
  }
  const count = extractClientFromAsar(asar, target);
  console.log(`Cliente de T3 extraído en ${target} (${count} archivos).`);
} else {
  console.log(`Se reutiliza el cliente existente en ${target}.`);
}

copyRuntime(runtimeDir, target);
patchIndex(indexPath);
console.log('Bloub instalado y index.html parcheado.');
console.log('');
console.log('Siguiente paso: abrí T3 Code y elegí');
console.log('  View -> Use Custom Frontend...  (en Windows, Alt para mostrar el menú)');
console.log(`  Carpeta: ${target}`);
console.log('  Trust and Use.');
console.log('Para volver atrás: View -> Restore Bundled Frontend.');
