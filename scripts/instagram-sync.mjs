// Copies the owner's latest Instagram posts into the site: small images in public/images/instagram/ and a list in
// src/data/instagram.yml, which the Design page reads. Run by .github/workflows/instagram.yml every week; the site build
// never calls Instagram, so if this script fails the last copied posts stay on the site.
//
//   node scripts/instagram-sync.mjs refresh   renews a 60-day Instagram token; writes the new token to the file named
//                                             by IG_TOKEN_OUT (the workflow stores it back in the INSTAGRAM_TOKEN secret)
//   node scripts/instagram-sync.mjs fetch     copies the latest posts
//
// Two kinds of token work:
//   EAA...  system user token from the App Dashboard's "API setup with unified login" (apps created from late 2026).
//           It does not expire. Calls go to graph.facebook.com; the account is the system user's assigned Instagram
//           account (me/assigned_instagram_accounts). Nothing to renew. (This is the owner's token.)
//   IG...   Instagram user token ("API setup with Instagram login", older apps). Valid 60 days; calls go to
//           graph.instagram.com/me; renewed weekly, which needs the SECRETS_PAT secret to store the new token.
//
// Env: IG_TOKEN (the INSTAGRAM_TOKEN secret), IG_TOKEN_OUT and HAS_PAT (refresh only), IG_COUNT (posts, default 16).
// Only posts whose caption contains the tag #designwork are copied (the owner's choice: the account also carries
// research news). Captions are read only for that test; they are never stored or shown. Alt text comes from the post's
// own Instagram alt text, when set. The token is never printed. Images are at most 640 px wide, re-encoded without metadata (owner's rule: no
// high-resolution images on the site).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'src/data/instagram.yml');
const IMG_DIR = join(ROOT, 'public/images/instagram');
const VERSION = 'v27.0';
const MAX_W = 640;
const COUNT = Number(process.env.IG_COUNT || 16);
const TAG = /(^|[^\p{L}\p{N}_])#designwork(?![\p{L}\p{N}_])/iu;
const token = process.env.IG_TOKEN?.trim();
const IG_TOKEN_KIND = token?.startsWith('IG');
// IG_API_BASE is only for local tests against a stub server.
const API = process.env.IG_API_BASE || (IG_TOKEN_KIND ? 'https://graph.instagram.com' : 'https://graph.facebook.com');

const die = (msg) => { console.error(`::error::${msg}`); process.exit(1); };
if (!token) {
  // Before the owner has added the secret: finish quietly instead of failing every week.
  console.log('::notice::INSTAGRAM_TOKEN is not set yet; nothing to copy.');
  process.exit(0);
}
// Hide the token from the workflow log even if a library error echoes a URL.
console.log(`::add-mask::${token}`);

async function api(path, params = {}) {
  const url = new URL(path.startsWith('http') ? path : `${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('access_token', token);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error ?? {};
    throw new Error(`Instagram API ${res.status} on ${url.pathname}: ${e.message ?? res.statusText} (code ${e.code ?? '?'})`);
  }
  return body;
}

async function refresh() {
  if (!IG_TOKEN_KIND) {
    console.log('System user token: it does not expire, nothing to renew.');
    return;
  }
  if (process.env.HAS_PAT !== 'true') {
    console.log('::warning::SECRETS_PAT is not set, so the 60-day Instagram token is not renewed.');
    return;
  }
  const out = process.env.IG_TOKEN_OUT;
  if (!out) die('IG_TOKEN_OUT is not set.');
  try {
    const r = await api('refresh_access_token', { grant_type: 'ig_refresh_token' });
    if (!r.access_token) die('refresh returned no token.');
    console.log(`::add-mask::${r.access_token}`);
    writeFileSync(out, r.access_token, { mode: 0o600 });
    const days = Math.round((r.expires_in ?? 0) / 86400);
    console.log(`Token renewed; valid for ${days} days${r.access_token === token ? ' (same token string)' : ' (new token string)'}.`);
  } catch (err) {
    // A token younger than 24 hours cannot be renewed yet; it is still valid, so the fetch can go on.
    console.log(`::warning::Token not renewed: ${err.message}`);
  }
}

const clean = (s) => (s ?? '').replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, 200);

async function imageUrl(m) {
  if (m.media_type === 'VIDEO') return m.thumbnail_url;
  if (m.media_url) return m.media_url;
  if (m.media_type === 'CAROUSEL_ALBUM') {
    const kids = await api(`${VERSION}/${m.id}/children`, { fields: 'media_type,media_url,thumbnail_url' });
    const first = kids.data?.[0];
    return first ? (first.media_type === 'VIDEO' ? first.thumbnail_url : first.media_url) : undefined;
  }
  return undefined;
}

async function fetchPosts() {
  let me;
  if (IG_TOKEN_KIND) {
    me = await api(`${VERSION}/me`, { fields: 'user_id,username' });
    me.mediaPath = `${VERSION}/me/media`;
  } else {
    const accounts = await api(`${VERSION}/me/assigned_instagram_accounts`, { fields: 'id,username' });
    const acct = accounts.data?.[0];
    if (!acct) die('The token has no Instagram account assigned (App Dashboard: assign the account to the system user).');
    me = { username: acct.username, mediaPath: `${VERSION}/${acct.id}/media` };
  }
  const fields = 'id,media_type,media_url,thumbnail_url,permalink,timestamp,alt_text,caption';
  const posts = [];
  let seen = 0;
  let page = await api(me.mediaPath, { fields, limit: '50' });
  while (posts.length < COUNT) {
    for (const m of page.data ?? []) {
      seen++;
      if (posts.length >= COUNT) break;
      if (!TAG.test(m.caption ?? '')) continue;
      if (!m.permalink?.startsWith('https://www.instagram.com/')) continue;
      // One bad post (no image, a failed download, a file that is not an image) is skipped, not fatal.
      let data, info;
      try {
        const src = await imageUrl(m);
        if (!src) throw new Error('no image (for example a video with licensed audio)');
        const res = await fetch(src);
        if (!res.ok) throw new Error(`image download ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        // rotate() applies the camera orientation; sharp drops all metadata (EXIF, location) unless asked to keep it.
        ({ data, info } = await sharp(buf).rotate().resize({ width: MAX_W, withoutEnlargement: true })
          .jpeg({ quality: 78, mozjpeg: true }).toBuffer({ resolveWithObject: true }));
      } catch (err) {
        console.log(`::warning::Skipped ${m.permalink}: ${err.message}`);
        continue;
      }
      mkdirSync(IMG_DIR, { recursive: true });
      writeFileSync(join(IMG_DIR, `${m.id}.jpg`), data);
      posts.push({
        id: String(m.id),
        permalink: m.permalink,
        date: m.timestamp.slice(0, 10),
        type: m.media_type.toLowerCase(),
        image: `images/instagram/${m.id}.jpg`,
        width: info.width,
        height: info.height,
        ...(clean(m.alt_text) ? { alt: clean(m.alt_text) } : {}),
      });
    }
    if (posts.length >= COUNT || !page.paging?.next) break;
    page = await api(page.paging.next);
  }
  // No posts at all means an API problem: keep what the site has. Posts but none tagged is a real state (the strip hides).
  if (seen === 0) die('Instagram returned no posts; the site keeps the previous ones.');
  if (posts.length === 0) console.log('::notice::No post is tagged #designwork yet; the Design page shows no Instagram strip.');

  const prev = existsSync(DATA) ? readFileSync(DATA, 'utf8') : '';
  const old = parse(prev) ?? {};
  const header = prev.split('\n').filter((l) => l.startsWith('#')).join('\n');
  const next = { handle: me.username, checked: old.checked ?? null, posts };
  writeFileSync(DATA, `${header}\n\n${stringify(next, { lineWidth: 0 })}`);
  const keep = new Set(posts.map((p) => `${p.id}.jpg`));
  if (existsSync(IMG_DIR)) for (const f of readdirSync(IMG_DIR)) if (!keep.has(f)) rmSync(join(IMG_DIR, f));
  console.log(`Copied ${posts.length} posts tagged #designwork from @${me.username} (${seen} posts checked).`);
}

const mode = process.argv[2];
try {
  if (mode === 'refresh') await refresh();
  else if (mode === 'fetch') await fetchPosts();
  else die('usage: node scripts/instagram-sync.mjs refresh|fetch');
} catch (err) {
  die(`${err.message}. The site keeps the posts it already has.`);
}
