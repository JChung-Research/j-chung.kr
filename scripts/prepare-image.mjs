// Prepares an image for the site under the owner's rule of no high-resolution images: at most 1400 px on the long side
// (never enlarged), JPEG, no EXIF/XMP or location metadata, transparent areas flattened onto white.
//
//   node scripts/prepare-image.mjs <source image> <name>        writes public/images/design/<name>.jpg
//   node scripts/prepare-image.mjs <source image> <path.jpg>    writes that path inside public/
//
// Keep the original outside the repository (for example in ../context/); only the prepared copy goes in public/.
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MAX = 1400;
const [src, name] = process.argv.slice(2);
if (!src || !name) {
  console.error('usage: node scripts/prepare-image.mjs <source image> <name | path/inside/public.jpg>');
  process.exit(1);
}
const rel = name.includes('/') ? name : `images/design/${name.replace(/\.jpe?g$/i, '')}.jpg`;
const out = join(ROOT, 'public', rel);
mkdirSync(dirname(out), { recursive: true });
const info = await sharp(src)
  .rotate()
  .flatten({ background: '#ffffff' })
  .resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true })
  .jpeg({ quality: 84, mozjpeg: true })
  .toFile(out);
console.log(`${rel}  ${info.width}x${info.height}  ${Math.round(info.size / 1024)} KB`);
