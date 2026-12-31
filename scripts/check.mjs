// npm run check = astro build, then this script. Verifies dist/:
//   1. every internal href/src/srcset (and meta-refresh target) resolves to a file, with the right base;
//      #fragments must exist on the target page;
//   2. the four CV-printed redirect pages exist with the right targets;
//   3. no em dash or en dash in visible text;
//   4. mode rules: preview = noindex on every page, Disallow robots, no sitemap, no PDFs; production = sitemap;
//      no CNAME anywhere; offline = nothing outside the short list below, no menu, only the homepage in search;
//   5. (not offline) the full-list pages behind the homepage highlights exist, are linked from the homepage and,
//      in production, are in the sitemap;
//   6. images in public/images/ follow the owner's rule of no high-resolution images: at most 1400 px on the long
//      side (Instagram copies at most 640 px wide), with no EXIF, XMP or embedded location data;
//   7. visitor statistics: the CV-printed redirects count the visit before they move on, and no page has Google Analytics
//      (the owner's decision: GoatCounter only, so the site needs no cookie notice).
// Exit code 1 on any failure.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, SITE, IS_PREVIEW, IS_OFFLINE, SITE_MODE, GOATCOUNTER_CODE } from '../astro.config.mjs';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const BASE_PATH = BASE.endsWith('/') ? BASE : BASE + '/';
const SITE_ROOT = new URL(BASE_PATH, SITE).href; // e.g. https://j-chung.kr/

// The CV-printed URLs. Kept here on purpose as a second, independent copy of src/lib/redirects.ts.
const CV_REDIRECTS = {
  'ornl-profile': 'https://www.ornl.gov/staff-profile/jihoon-chung',
  'google-scholar': 'https://scholar.google.com/citations?user=ExZUcKYAAAAJ&hl=en',
  orcid: 'https://orcid.org/0000-0001-8488-0815',
  linkedin: 'https://www.linkedin.com/in/jihoon-chung/',
};

const failures = [];
const fail = (msg) => failures.push(msg);

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '\u2013', mdash: '\u2014', middot: '\u00b7', copy: '\u00a9', larr: '\u2190', rarr: '\u2192' };
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return NAMED[e.toLowerCase()] ?? m;
  });
}

if (!existsSync(DIST)) {
  console.error('dist/ not found. Run the build first (npm run check does both).');
  process.exit(1);
}
const files = walk(DIST);
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const rel = (f) => relative(DIST, f).split('\\').join('/');

// ids per page, for fragment checks
const idCache = new Map();
function idsOf(file) {
  if (!idCache.has(file)) {
    const html = readFileSync(file, 'utf8');
    idCache.set(file, new Set([...html.matchAll(/\sid=(?:"([^"]*)"|'([^']*)')/g)].map((m) => m[1] ?? m[2])));
  }
  return idCache.get(file);
}

/** Map a site path ("/j-chung.kr/research/") to a dist file, or null. */
function resolvePath(pathname) {
  let p = decodeURIComponent(pathname);
  if (!p.startsWith(BASE_PATH)) return { error: `not under base ${BASE_PATH}` };
  p = p.slice(BASE_PATH.length);
  const target = join(DIST, p);
  if (p === '' || p.endsWith('/')) {
    const idx = join(target, 'index.html');
    return existsSync(idx) ? { file: idx } : { error: 'no index.html' };
  }
  if (existsSync(target) && statSync(target).isFile()) return { file: target };
  if (existsSync(join(target, 'index.html'))) return { error: 'missing trailing slash' };
  return { error: 'file not found' };
}

let linkCount = 0;
function checkRef(page, raw, what) {
  const ref = decode(raw.trim());
  if (!ref || /^(mailto:|tel:|data:|javascript:)/i.test(ref)) return;
  let url;
  if (/^https?:\/\//i.test(ref) || ref.startsWith('//')) {
    const abs = ref.startsWith('//') ? 'https:' + ref : ref;
    if (!abs.startsWith(SITE_ROOT)) return; // external
    url = new URL(abs);
  } else {
    if (ref.startsWith('#')) {
      const id = ref.slice(1);
      if (id && !idsOf(page).has(decodeURIComponent(id))) fail(`${rel(page)}: ${what} "${ref}" has no matching id on the page`);
      linkCount++;
      return;
    }
    if (!ref.startsWith('/')) {
      fail(`${rel(page)}: ${what} "${ref}" is relative; use the base-aware url() helper`);
      return;
    }
    url = new URL(ref, 'https://example.invalid/');
  }
  linkCount++;
  const r = resolvePath(url.pathname);
  if (r.error) {
    fail(`${rel(page)}: ${what} "${ref}" -> ${r.error}`);
    return;
  }
  const frag = url.hash.slice(1);
  if (frag && r.file.endsWith('.html') && !idsOf(r.file).has(decodeURIComponent(frag))) {
    fail(`${rel(page)}: ${what} "${ref}" -> #${frag} not found in ${rel(r.file)}`);
  }
}

// ---------- 1. links ----------
for (const page of htmlFiles) {
  const html = readFileSync(page, 'utf8');
  for (const m of html.matchAll(/<[a-z][^>]*>/gi)) {
    const tag = m[0];
    for (const a of tag.matchAll(/\s(href|src|srcset)=(?:"([^"]*)"|'([^']*)')/gi)) {
      const name = a[1].toLowerCase();
      const value = a[2] ?? a[3];
      if (name === 'srcset') value.split(',').forEach((part) => checkRef(page, part.trim().split(/\s+/)[0], 'srcset'));
      else checkRef(page, value, name);
    }
    const refresh = tag.match(/http-equiv=["']refresh["'][^>]*content=["'][^;]*;\s*url=([^"']+)["']/i);
    if (refresh) checkRef(page, refresh[1], 'meta refresh');
    if (/property=["']og:image["']/.test(tag)) {
      const c = tag.match(/content=["']([^"']+)["']/);
      if (c) checkRef(page, c[1], 'og:image');
    }
  }
}
// web manifest icons
for (const f of files.filter((f) => f.endsWith('.webmanifest'))) {
  const manifest = JSON.parse(readFileSync(f, 'utf8'));
  for (const icon of manifest.icons ?? []) {
    if (!existsSync(join(dirname(f), icon.src))) fail(`${rel(f)}: icon ${icon.src} not found`);
  }
}

// ---------- 2. CV-printed redirects ----------
for (const [path, target] of Object.entries(CV_REDIRECTS)) {
  const file = join(DIST, path, 'index.html');
  if (!existsSync(file)) {
    fail(`CV redirect /${path}/ is missing`);
    continue;
  }
  const html = readFileSync(file, 'utf8');
  const refresh = html.match(/http-equiv=["']refresh["'][^>]*content=["']0;\s*url=([^"']+)["']/i);
  if (!refresh || decode(refresh[1]) !== target) fail(`CV redirect /${path}/: meta refresh target is ${refresh ? decode(refresh[1]) : 'missing'}, expected ${target}`);
  if (!html.includes(`location.replace(${JSON.stringify(target)})`)) fail(`CV redirect /${path}/: location.replace("${target}") missing`);
  const links = [...html.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)].map((m) => decode(m[1]));
  if (!links.includes(target)) fail(`CV redirect /${path}/: visible link to ${target} missing`);
}

// ---------- 3. em and en dashes in visible text ----------
for (const page of htmlFiles) {
  const html = readFileSync(page, 'utf8')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const attrs = [...html.matchAll(/\s(?:alt|title|aria-label|placeholder)=(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2]);
  const metas = [...html.matchAll(/<meta\s[^>]*(?:name|property)=["'](?:description|og:title|og:description|og:image:alt)["'][^>]*>/gi)]
    .map((m) => (m[0].match(/content=["']([^"']*)["']/) || [])[1] || '');
  const visible = [html.replace(/<[^>]+>/g, ' '), ...attrs, ...metas].map(decode).join('\n');
  const hits = [...visible.matchAll(/.{0,30}[\u2013\u2014].{0,30}/g)].map((m) => m[0].replace(/\s+/g, ' '));
  if (hits.length) {
    hits.forEach((h) => fail(`${rel(page)}: em/en dash in visible text: "${h}"`));
  }
}

// ---------- 4. mode rules ----------
if (files.some((f) => /(^|[\\/])CNAME$/.test(f)) || existsSync(join(ROOT, 'public', 'CNAME'))) fail('CNAME file found; the custom domain is attached at cutover, not in the repo');
const robots = existsSync(join(DIST, 'robots.txt')) ? readFileSync(join(DIST, 'robots.txt'), 'utf8') : '';
if (IS_PREVIEW) {
  if (!/Disallow:\s*\/\s*$/m.test(robots)) fail('preview: robots.txt must Disallow: /');
  if (existsSync(join(DIST, 'sitemap-index.xml'))) fail('preview: sitemap must not be generated');
  if (files.some((f) => /\.pdf$/i.test(f) && f.startsWith(DIST))) fail('preview: PDFs must not be in the preview build (they cannot carry noindex)');
  for (const page of htmlFiles) {
    if (/^google[0-9a-f]+\.html$/.test(rel(page))) continue; // Google ownership file: one line of text, not a page
    if (!/<meta name="robots" content="noindex, nofollow">/.test(readFileSync(page, 'utf8'))) fail(`preview: ${rel(page)} lacks noindex, nofollow`);
  }
} else {
  if (!existsSync(join(DIST, 'sitemap-index.xml'))) fail('production: sitemap-index.xml missing');
  if (!robots.includes(`Sitemap: ${SITE_ROOT}sitemap-index.xml`)) fail('production: robots.txt does not point to the sitemap');
}

const sitemapXml = files.filter((f) => /sitemap-\d+\.xml$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
if (IS_OFFLINE) {
  // Kept here on purpose as a second, independent copy of OFFLINE_KEEP in astro.config.mjs.
  const ALLOWED = new Set(['index.html', '404.html', 'cv/index.html', 'google31c88182333a88b5.html', 'robots.txt', 'sitemap-index.xml', 'sitemap-0.xml',
    'favicon.ico', 'apple-touch-icon.png', 'apple-touch-icon-32x32.png', 'android-chrome-192x192.png', 'android-chrome-512x512.png', 'site.webmanifest',
    ...Object.keys(CV_REDIRECTS).map((p) => `${p}/index.html`)]);
  const built = new Set(files.map(rel));
  for (const f of built) if (!ALLOWED.has(f) && !/^_astro\/[^/]+\.css$/.test(f)) fail(`offline: ${f} must not be published`);
  for (const f of ALLOWED) if (!built.has(f)) fail(`offline: ${f} is missing`);
  const read = (f) => (built.has(f) ? readFileSync(join(DIST, f), 'utf8') : '');
  const home = read('index.html');
  if (!home.includes('This website is temporarily offline.')) fail('offline: the homepage is not the offline page');
  if (/name="robots"/.test(home) || !home.includes(`<link rel="canonical" href="${SITE_ROOT}">`)) fail('offline: the homepage must stay in search results (no robots tag, canonical to itself)');
  if (!home.includes('name="naver-site-verification"')) fail('offline: the Naver ownership tag is missing from the homepage');
  for (const f of ['cv/index.html', '404.html']) if (!/<meta name="robots" content="noindex, nofollow">/.test(read(f))) fail(`offline: ${f} lacks noindex, nofollow`);
  for (const page of htmlFiles) if (/<nav aria-label="Main"/.test(readFileSync(page, 'utf8'))) fail(`offline: ${rel(page)} still has the menu`);
  const locs = [...sitemapXml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  if (locs.length !== 1 || locs[0] !== SITE_ROOT) fail(`offline: the sitemap must list only ${SITE_ROOT} (found: ${locs.join(', ') || 'nothing'})`);
}

// ---------- 5. full-list pages linked from the homepage highlights ----------
const HOME_LIST_PAGES = ['news/', 'software/', 'design/', 'publications/'];
const homeFile = join(DIST, 'index.html');
const homeHrefs = existsSync(homeFile)
  ? new Set([...readFileSync(homeFile, 'utf8').matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)].map((m) => decode(m[1])))
  : new Set();
for (const page of IS_OFFLINE ? [] : HOME_LIST_PAGES) {
  linkCount++;
  if (!existsSync(join(DIST, page, 'index.html'))) fail(`/${page} is missing`);
  if (!homeHrefs.has(BASE_PATH + page)) fail(`homepage does not link to ${BASE_PATH}${page}`);
  if (!IS_PREVIEW && !sitemapXml.includes(`<loc>${SITE_ROOT}${page}</loc>`)) fail(`production: sitemap does not list ${SITE_ROOT}${page}`);
}

// ---------- 6. image size and metadata (owner's rule: no high-resolution images) ----------
// One exception, the owner's decision (2026-12-13): the full-size system architecture figure from the SimBuild paper
// (already public at full size in the paper), linked as "Open the figure at full size" on the GEB page.
const IMG_EXCEPTIONS = new Set(['images/fig1-bem-architecture.png']);
const IMG_DIR = join(ROOT, 'public', 'images');
let imageCount = 0;
for (const f of existsSync(IMG_DIR) ? walk(IMG_DIR).filter((f) => /\.(jpe?g|png|webp|avif|gif)$/i.test(f)) : []) {
  const relPath = relative(join(ROOT, 'public'), f).split('\\').join('/');
  const m = await sharp(f).metadata();
  imageCount++;
  const long = Math.max(m.width ?? 0, m.height ?? 0);
  if (relPath.startsWith('images/instagram/') && (m.width ?? 0) > 640) fail(`${relPath}: Instagram copies must be at most 640 px wide (${m.width} px)`);
  if (long > 1400 && !IMG_EXCEPTIONS.has(relPath)) fail(`${relPath}: ${m.width}x${m.height} px; images must be at most 1400 px on the long side (no high-resolution images)`);
  if (m.exif || m.xmp) fail(`${relPath}: has embedded EXIF/XMP metadata; re-export it without metadata`);
}

// ---------- 7. visitor statistics ----------
for (const page of htmlFiles) {
  if (/googletagmanager\.com|google-analytics\.com/i.test(readFileSync(page, 'utf8'))) fail(`${rel(page)}: Google Analytics must not be on the site (it would need a cookie notice and a privacy page)`);
}
for (const path of GOATCOUNTER_CODE ? Object.keys(CV_REDIRECTS) : []) {
  const file = join(DIST, path, 'index.html');
  if (existsSync(file) && !/<script>try\{[^<]*goatcounter\.com\/count[^<]*\}catch\(x\)\{\}location\.replace\(/.test(readFileSync(file, 'utf8'))) fail(`CV redirect /${path}/: the visitor counter is missing or comes after the redirect`);
}

// ---------- report ----------
console.log(`check (${SITE_MODE}, base ${BASE_PATH}): ${htmlFiles.length} pages, ${linkCount} internal links and assets checked, ${Object.keys(CV_REDIRECTS).length} CV redirects checked, dash scan on ${htmlFiles.length} pages, ${imageCount} images within the size rule.`);
if (failures.length) {
  console.error(`\n${failures.length} problem(s):`);
  failures.forEach((f) => console.error('  - ' + f));
  process.exit(1);
}
console.log('All checks passed.');
