import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const staticAssets = [
  ['public/images', 'dist/images'],
  ['public/fonts', 'dist/fonts'],
  ['seed/photos', 'dist/seed/photos'],
];

for (const [source, destination] of staticAssets) {
  const destinationPath = resolve(projectRoot, destination);
  await mkdir(dirname(destinationPath), { recursive: true });
  await cp(resolve(projectRoot, source), destinationPath, { recursive: true });
}

await cp(
  resolve(projectRoot, 'dist/index.html'),
  resolve(projectRoot, 'dist/404.html'),
);
