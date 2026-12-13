import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { build } from 'esbuild';
import { CUSTOMER_ACCOUNT, DVOLADA_APPS } from '../src/dvolada-apps.js';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const assets = {};
const files = [
  'index.html', 'sw.js', 'version.json', 'manifest-live.webmanifest',
  CUSTOMER_ACCOUNT.slice(1)+'index.html',
  ...DVOLADA_APPS.flatMap(a=>['index.html','sw.js','manifest.webmanifest','icon-192.png','icon-512.png'].map(f=>a.path.slice(1)+f)),
  'push/onesignal/OneSignalSDKWorker.js',
  'icon-clean-192.png', 'icon-clean-512.png', 'logo.png',
  'dvolada-slide-white.svg', 'dvolada-d-symbol.svg', 'dvolada-flash-dark.svg', 'dvolada-flash-light.svg',
  'icono D dvolada png.png', 'file_0000000022ac820d8d3528d798a39488.png',
  'file_00000000e77081fd8cf8ee8349e461b6.png',
  ...(await readdir('dist/branding/v1.0.2')).filter(name=>name.endsWith('.webp')||name==='control-icon.png'||name.endsWith('.json')).map(name=>'branding/v1.0.2/'+name),
  ...(await readdir('dist/assets')).sort().map(name => 'assets/' + name),
];
for (const name of files) {
  let bytes = await readFile('dist/' + name);
  if (name === 'logo.png' || name === 'icono D dvolada png.png' || name.startsWith('file_')) {
    bytes = await sharp(bytes).resize({ width: 320, withoutEnlargement: true }).png().toBuffer();
  }
  const type = types[extname(name)];
  if (!type) throw Error('Unknown asset type: ' + name);
  assets['/' + encodeURI(name)] = [type, gzipSync(bytes).toString('base64')];
}
await build({
  stdin: {
    contents: (await readFile('staging/qa-worker.mjs', 'utf8')).replace(
      "import { assets } from './.qa-assets.mjs';",
      'const assets = ' + JSON.stringify(assets) + ';',
    ),
    resolveDir: new URL('../staging/', import.meta.url).pathname,
  },
  bundle: true,
  format: 'esm',
  minify: true,
  outfile: 'dist/qa-worker.mjs',
});
