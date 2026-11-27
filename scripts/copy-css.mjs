import { copyFile, mkdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await copyFile('src/css/webglassfx.css', 'dist/webglassfx.css');
console.log('Copied dist/webglassfx.css');
