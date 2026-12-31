// The owner's link to the full CV (PDF), an address on this site that the owner sends to people. No page shows, links or
// mentions it (owner's decision, 2026-12-27, for privacy). Its name and the repository that holds the PDF are Actions
// secrets; do not write them in code, commits or issues.
//   CV_LINK_NAME  the last part of the address (5 to 40 lowercase letters, digits and hyphens)
//   CV_LINK_REPO  owner/name of the public repository that holds the PDF: the only .pdf file in its top folder, or the
//                 only one with "CV" in its name
//
//   node scripts/cv-link.mjs add      after the build: put the PDF and a small redirect page into dist/
//   node scripts/cv-link.mjs changed  scheduled job: is the PDF newer than the one online? (output "changed")
//
// When the repository cannot be read, the PDF that is online now is used again, so the link keeps working.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countVisit } from '../src/lib/count-visit.mjs';

const SITE = 'https://j-chung.kr';
const FILE = 'Jihoon-Chung-CV.pdf'; // the name people see when they save it
const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const [NAME, REPO] = ['CV_LINK_NAME', 'CV_LINK_REPO'].map((key) => (process.env[key] || '').trim());

const warn = (message) => console.log(`::warning::${message}`);
const isPdf = (b) => Boolean(b) && b.length > 10_000 && b.length < 10_000_000 && b.subarray(0, 5).toString('latin1') === '%PDF-';

/** The PDF in the owner's repository, or null. */
function fromRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'cv-'));
  try {
    try {
      const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
      execFileSync('git', ['clone', '--quiet', '--depth', '1', `https://github.com/${REPO}.git`, join(dir, 'repo')], { env, stdio: 'pipe', timeout: 120_000 });
    } catch {
      throw new Error('git could not copy it'); // git's own message would name the repository in the public log
    }
    let pdfs = readdirSync(join(dir, 'repo')).filter((f) => /\.pdf$/i.test(f));
    if (pdfs.length > 1) pdfs = pdfs.filter((f) => /cv/i.test(f));
    if (pdfs.length !== 1) throw new Error('its top folder must have one PDF, or one with "CV" in its name');
    const pdf = readFileSync(join(dir, 'repo', pdfs[0]));
    if (!isPdf(pdf)) throw new Error('its PDF is damaged or larger than 10 MB');
    return pdf;
  } catch (e) {
    warn(`The repository with the CV PDF could not be used: ${e.message}.`);
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The PDF that is online now, or null. */
async function online() {
  try {
    const r = await fetch(`${SITE}/${NAME}/${FILE}?t=${Date.now()}`, { signal: AbortSignal.timeout(60_000) });
    const pdf = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    return isPdf(pdf) ? pdf : null;
  } catch {
    return null;
  }
}

const page = (target) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>CV | Jihoon Chung, Ph.D.</title>
  <meta name="robots" content="noindex, nofollow">
  <meta http-equiv="refresh" content="0; url=${target}">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <script>${countVisit((process.env.GOATCOUNTER_CODE || '').trim())}location.replace(${JSON.stringify(target)});</script>
  <style>
    body{margin:0;padding:48px 16px;background:#f3f4f1;color:#121417;font:400 17px/1.6 Georgia,"Times New Roman",serif}
    a{color:#2340c2}
    @media (prefers-color-scheme: dark){body{background:#101214;color:#e7e8e4}a{color:#93a6ff}}
  </style>
</head>
<body>
  <p>Continue to <a href="${target}">the CV of Jihoon Chung, Ph.D. (PDF)</a>.</p>
</body>
</html>
`;

async function add() {
  if (process.env.SITE_MODE === 'preview') return console.log('Preview: the CV link is left out.');
  const pdf = fromRepo() ?? (await online());
  if (!pdf) return warn('No CV PDF was found, so this version of the site has no CV link.');
  const dir = join(DIST, NAME);
  if (existsSync(dir)) throw new Error('CV_LINK_NAME is already a page of this site; choose another name.');
  mkdirSync(dir);
  writeFileSync(join(dir, FILE), pdf);
  writeFileSync(join(dir, 'index.html'), page(`/${NAME}/${FILE}`));
  console.log(`Added the CV link (${Math.round(pdf.length / 1024)} KB).`);
}

async function changed() {
  const now = fromRepo();
  const old = now && (await online());
  const isNew = Boolean(now) && !(old && now.equals(old));
  console.log(isNew ? 'New CV PDF.' : 'No new CV PDF.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${isNew}\n`);
}

const command = { add, changed }[process.argv[2]];
if (!command) throw new Error('Use: node scripts/cv-link.mjs add | changed');
if (!NAME || !REPO) console.log('No CV link is set up.');
else if (!/^[a-z0-9][a-z0-9-]{4,39}$/.test(NAME)) throw new Error('CV_LINK_NAME must be 5 to 40 lowercase letters, digits and hyphens.');
else await command();
