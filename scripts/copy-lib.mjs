// Puts the browser builds next to the demo, so GitHub Pages also serves them as a CDN:
//   https://<user>.github.io/WebGlassFX/lib/webglassfx.global.js
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const files = ['webglassfx.global.js', 'webglassfx.module.js', 'webglassfx.css'];
await mkdir('demo-dist/lib', { recursive: true });
for (const f of files) await copyFile(`dist/${f}`, `demo-dist/lib/${f}`);

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
await writeFile('demo-dist/lib/version.json', JSON.stringify({ version, files }, null, 2) + '\n');
console.log(`Copied ${files.length} browser builds to demo-dist/lib (v${version})`);
