// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Build modes: the ONE place they are decided.
//   SITE_MODE=preview  -> GitHub Pages project preview, noindex everywhere, no sitemap, no PDFs.
//   SITE_MODE=offline  -> j-chung.kr is switched off for a while: only the personal links (CV_REDIRECTS), the CV page
//                         and a short "temporarily offline" homepage are published; every other address is a 404.
//   production or unset -> the full site at https://j-chung.kr.
// Any other value stops the build, so a typo can never publish the wrong version.
export const SITE_MODE = (process.env.SITE_MODE || '').trim() || 'production';
if (!['production', 'preview', 'offline'].includes(SITE_MODE)) throw new Error(`SITE_MODE must be production, preview or offline, not "${SITE_MODE}"`);
export const IS_PREVIEW = SITE_MODE === 'preview';
export const IS_OFFLINE = SITE_MODE === 'offline';
export const SITE = IS_PREVIEW ? 'https://jchung-research.github.io' : 'https://j-chung.kr';
export const BASE = IS_PREVIEW ? '/j-chung.kr' : '/';

// GoatCounter site code (the "xxx" in xxx.goatcounter.com). Empty means no analytics tag at all.
export const GOATCOUNTER_CODE = (process.env.GOATCOUNTER_CODE || '').trim();

// Preview only: delete every PDF from the build output. A PDF cannot carry a noindex tag, so the
// preview leaves it out; the production build keeps it.
const dropPdfs = {
  name: 'drop-pdfs-in-preview',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
        const f = join(d, e.name);
        if (e.isDirectory()) walk(f);
        else if (/\.pdf$/i.test(e.name)) rmSync(f);
      });
      walk(fileURLToPath(dir));
    },
  },
};

// Offline only: build the two pages in src/offline/, put them in place of the homepage and the 404 page, then delete
// everything that is not on this list. scripts/check.mjs keeps its own copy of the list and stops on anything extra.
const OFFLINE_KEEP = [
  /^index\.html$/, /^404\.html$/, /^cv\/index\.html$/, /^(ornl-profile|google-scholar|orcid|linkedin)\/index\.html$/,
  /^google[0-9a-f]+\.html$/, /^robots\.txt$/, /^sitemap-(index|\d+)\.xml$/,
  /^favicon\.ico$/, /^(apple-touch-icon|android-chrome)[^/]*\.png$/, /^site\.webmanifest$/,
];
const offlineSite = {
  name: 'offline-site',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => injectRoute({ pattern: '/offline/[page]', entrypoint: './src/offline/[page].astro' }),
    'astro:build:done': ({ dir }) => {
      const dist = fileURLToPath(dir);
      renameSync(join(dist, 'offline/home/index.html'), join(dist, 'index.html'));
      renameSync(join(dist, 'offline/404/index.html'), join(dist, '404.html'));
      const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
      const all = walk(dist).map((f) => relative(dist, f).split('\\').join('/'));
      const kept = all.filter((f) => OFFLINE_KEEP.some((r) => r.test(f)));
      // Style sheets (_astro/) stay only when a kept page uses them.
      const html = kept.filter((f) => f.endsWith('.html')).map((f) => readFileSync(join(dist, f), 'utf8')).join('\n');
      const keep = new Set([...kept, ...all.filter((f) => f.startsWith('_astro/') && html.includes(basename(f)))]);
      all.filter((f) => !keep.has(f)).forEach((f) => rmSync(join(dist, f)));
      const prune = (d) => readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).forEach((e) => {
        prune(join(d, e.name));
        if (existsSync(join(d, e.name)) && readdirSync(join(d, e.name)).length === 0) rmSync(join(d, e.name), { recursive: true });
      });
      prune(dist);
    },
  },
};

// Redirect pages are kept out of the sitemap. Offline, only the homepage is in it.
const NOT_IN_SITEMAP = /\/(ornl-profile|google-scholar|orcid|linkedin|about|blog|designworks|Research[_-][^/]*)\/$/;

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: IS_PREVIEW
    ? [dropPdfs]
    : IS_OFFLINE
      ? [sitemap({ filter: (page) => page === `${SITE}/` }), offlineSite]
      : [sitemap({ filter: (page) => !NOT_IN_SITEMAP.test(page) })],
  vite: {
    define: {
      __SITE_MODE__: JSON.stringify(SITE_MODE),
      __GOATCOUNTER_CODE__: JSON.stringify(GOATCOUNTER_CODE),
    },
  },
});
