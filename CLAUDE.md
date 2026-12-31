# j-chung.kr: maintenance guide

Personal research website of Jihoon Chung, Ph.D. Astro 5.18.2 (pinned), static output, deployed to
GitHub Pages by `.github/workflows/deploy.yml`. Content lives in `src/data/*.yml`; pages render from it.

## Rules (read before changing any text)

- Every claim must trace to `/Users/jihoon.ai/projects/faculty-applications/masters/canonical-facts.md`
  or the latest CV. If it is not there, do not add it; ask the owner.
- Role on sponsored projects: **"Contributor"**; for ORBIT, **"designer and developer"** (both as on the CV). Never "lead", "PI",
  "principal investigator" or "managed" for a project the owner did not lead.
- Never list work in progress, submitted or under review, or proposals that are not funded.
- **No CV PDF on the site** (the owner's decision, 2026-12-27, for privacy): no page shows, links or mentions one. The owner
  shares it through an address that they send to people, see "CV link".
- No unpublished numbers. Only numbers already in a published paper or report, or on the CV.
- No em dashes or en dashes anywhere in site text (use commas, colons, "to" for ranges). `npm run check` enforces this.
- Never write "trained as an architect".
- Email address: only in the footer (`contact@j-chung.kr`, the owner's choice). Not in the header, the homepage,
  the contact page or the JSON-LD; visitors write through the form on `/contact/`.
- Theme 3 is **"Human-Building Interaction"** (exact spelling).
- The CV-printed redirect URLs must never break: `/ornl-profile/`, `/google-scholar/`, `/orcid/`, `/linkedin/`
  (list in `src/lib/redirects.ts`; `npm run check` verifies them independently). Do not rename or remove them.
- Before every push: run `git fetch && git log HEAD..origin/main` and inspect any commits not made in the
  current session (the owner may have edited on GitHub). Rebase onto them; never force-push over them.
- Never add a `CNAME` file (the custom domain is attached at cutover, in the Pages settings).
- **No high-resolution images** (the owner's rule, so that nobody can take them without permission): every image in
  `public/images/` is at most 1400 px on the long side (one exception, the owner's choice: the
  full-size SimBuild architecture figure on the GEB page) and carries no EXIF/XMP metadata; Instagram copies are at most
  640 px wide. Never commit originals (for example the Drive originals in `../context/`). `npm run check` enforces it.
- The Instagram workflow commits to `main` as github-actions[bot] (`src/data/instagram.yml`,
  `public/images/instagram/`). Expect those commits when you fetch: rebase onto them before pushing.

## Commands

```sh
npm install                         # once
npm run dev                         # local preview at http://localhost:4321/ (live reload)
npm run build                       # production build into dist/ (https://j-chung.kr, base /)
SITE_MODE=preview npm run build     # preview build (https://jchung-research.github.io/j-chung.kr/, noindex)
npm run check                       # build + verify links, CV redirects, no dashes (run before every push)
SITE_MODE=preview npm run check     # same, in preview mode
SITE_MODE=offline npm run check     # same, for the offline version (see "Offline version")
SITE_MODE=preview npx astro preview # serve the preview build at http://localhost:4321/j-chung.kr/
```

Build modes are decided in one place, `astro.config.mjs` (`SITE_MODE`: production, preview or offline; any other
value stops the build). In GitHub Actions the mode comes from the repository variable `SITE_MODE`
(`gh variable get SITE_MODE -R JChung-Research/j-chung.kr`). Analytics: set the repository variable `GOATCOUNTER_CODE` (the `xxx` of `xxx.goatcounter.com`);
unset means no analytics tag at all. See "Visitor statistics".

Every internal link or asset must go through `url()` from `src/lib/site.ts` (base-aware). `npm run check`
fails on a root-relative link that ignores the base.

## Offline version

`SITE_MODE=offline` switches the site off for a while (the owner's choice, 2026-12-13). Only these stay: the four CV
redirects, the CV link, `/cv/` without the menu and with noindex, a short "temporarily offline" homepage (the only page left in
search results), the Google and Naver ownership proofs, the icons, `robots.txt` and a sitemap with the homepage. Every
other address and image is a 404. The two offline pages are in `src/offline/`; the list of files is `OFFLINE_KEEP` in
`astro.config.mjs`, with a second copy in `scripts/check.mjs`. The Instagram job skips itself while offline.

Never unpublish GitHub Pages, remove the custom domain or make the repository private to take the site offline: the
personal links would stop working.

Switch (only when the owner asks; use `offline` or `production`):

```sh
gh workflow enable deploy.yml -R JChung-Research/j-chung.kr      # GitHub turns scheduled workflows off after 60 quiet days
gh workflow enable instagram.yml -R JChung-Research/j-chung.kr   # (an error "already enabled" is fine)
gh variable set SITE_MODE --body production -R JChung-Research/j-chung.kr
gh workflow run deploy.yml --ref main -R JChung-Research/j-chung.kr
```

Then wait up to 10 minutes (CDN cache) and compare the live pages with a local build of the same mode. After going back
to production, ask the owner to resubmit the sitemap in Google Search Console and Naver Search Advisor.

## Where things are

| What | File |
| --- | --- |
| Name, role, bio, links, credentials, headshot, contact form settings | `src/data/profile.yml` |
| Degrees | `src/data/education.yml` |
| Research and work experience (CV page; the ongoing job must match `role` in profile.yml) | `src/data/experience.yml` |
| News (homepage shows the newest three; /news/ lists all) | `src/data/news.yml` |
| Publications (journal, conference, report, abstract, article, patent) | `src/data/publications.yml` |
| Sponsored projects (Grid-Interactive page) | `src/data/projects.yml` |
| Software (/software/; `home: true` = homepage) | `src/data/software.yml` |
| Languages & tools strip on /software/ (from the CV skills) | `src/data/skills.yml` |
| Videos (theme page "Demo" sections; posters in `public/images/videos/`) | `src/data/videos.yml`, `src/components/Video.astro` |
| Research themes (homepage theme cards, /research/ cards) | `src/data/themes.yml` |
| Recent projects (homepage cards, each with its own diagram) | `src/data/recent.yml`, `src/components/diagrams/Project*.astro` |
| Talks (/talks/ and the theme pages) | `src/data/talks.yml`, `src/components/TalkList.astro` |
| Teaching and mentoring (/teaching/: one entry per CV organization, items by section; head timeline) | `src/data/teaching.yml` |
| Service (juries shown on /teaching/; other kinds wait for a service page) | `src/data/service.yml` |
| Redirect pages | `src/lib/redirects.ts` |
| Search engine ownership (do not remove) | Google: `public/google31c88182333a88b5.html`; Naver: `NAVER_VERIFICATION` in `src/layouts/Base.astro` |
| CV link (never on a page) | `scripts/cv-link.mjs`, `.github/workflows/cv-link.yml`, Actions secrets |
| Design page work (three areas; images in `public/images/design/`) | `src/data/design.yml`, `scripts/prepare-image.mjs` |
| Images (size rule above) | `public/images/` |
| Instagram posts on /design/ (written by the weekly workflow, not by hand) | `src/data/instagram.yml`, `public/images/instagram/`, `src/components/InstagramStrip.astro` |
| Styles (copied from the approved mockups) | `src/styles/global.css` |
| Browser-tab title format | `src/layouts/Base.astro` (`fullTitle`) |
| Light/dark switch (header button; choice kept in localStorage) | `src/components/Header.astro`, scripts in `src/layouts/Base.astro` |

Each data file starts with a comment listing its fields. The build validates every file and stops with a
message naming the file and field if something is wrong. Use quotes around dates (`"2026-09"`).

## Recipes

**Add a publication** (`src/data/publications.yml`; order does not matter, pages sort by date):

```yaml
- id: eb2027                       # unique; anchor becomes #p-eb2027
  type: journal                    # journal | conference | report | abstract | article | patent
  title: Title as published
  authors: ["Chung, J.", "Coauthor, A."]   # "Chung, J." is bolded automatically; end with "et al." to shorten
  venue: Energy and Buildings      # italic
  year: 2027
  month: 3                         # optional
  volume: 350                      # optional: volume, issue, pages, number (article number)
  number: 116000
  doi: 10.1016/j.enbuild.2027.116000
  pdf:                             # optional open-access PDF URL
  code:                            # optional repository URL
  bibtex: chung2027energy
  short: Energy and Buildings 2027 # label used in "Paper:" links
  themes: [grid-interactive-efficient-buildings]
  selected: false                  # true = listed on the homepage
```

For proceedings use `venue: Proceedings of X 2027` and `place: City`; for reports use `publisher:`. Proceedings and
abstracts carry the year (and month) the work was presented, as on the CV. An entry without a DOI can carry
`link: { url: ..., label: NTRS }`. Patents: the CV's exact wording, `venue: Application Serial No. US...`,
`place: United States`. Never list work in progress, submitted or under review.

**Add a news item** (`src/data/news.yml`):

```yaml
- date: "2027-03"
  text: Paper on ... published in Energy and Buildings [[DOI]](https://doi.org/10.1016/j.enbuild.2027.116000).
```

`[label](url)` makes a link; `[[DOI]](url)` gives the small bracketed reference style. Optional
`link: { url: ..., label: DOI }` appends a reference at the end.

**Add a talk** (`src/data/talks.yml`; appears on the theme pages listed in `themes`):

```yaml
- date: "2027-03-02"
  title: Title of the talk
  event: Name of the session or conference
  organizer: ASHRAE
  kind: talk                       # talk (the CV's [Oral]) | poster | panel | workshop | invited (only if the CV says so)
  note:                            # optional, e.g. a prize
  themes: [grid-interactive-efficient-buildings]
```

Session chairing is service, not a talk.

**Add software** (`src/data/software.yml`; only tools named on the CV or in a published paper; /software/ groups by
theme in file order; the homepage shows the `home: true` entries, at most three):

```yaml
- id: newtool
  name: NewTool
  description: What it does, in one sentence.
  language: Python                 # leave empty if no public source states it
  stack: [Python, Brick Schema]    # from the repository or the paper
  visibility: public               # public (repo required) | private (no repo, "Code not public")
  repo: https://github.com/JChung-Research/newtool
  license: MIT                     # leave empty if the repository states none
  theme: interoperable-digital-twins
  home: false
  drawing:                         # optional project drawing: orbit | medical | obxml | ifcjson
  image:                           # or an image in public/, with image_alt
  papers: [eb2027]                 # publication ids that describe it
  guide:                           # optional: { label, url } of a public step-by-step guide ("Try it:")
```

**Add a sponsored project** (`src/data/projects.yml`; list order = file order; ask the owner first, they keep the list short):

```yaml
- title: Project title as on the CV
  sponsor: DOE Building Technologies Office
  start: "2027-01"
  end:                              # empty = "to present"
  role: Contributor
  report_doi:                       # optional; must also be in publications.yml
  theme: grid-interactive-efficient-buildings
```

**CV link** (`scripts/cv-link.mjs`, `.github/workflows/cv-link.yml`): the owner shares the full CV as a PDF through an address on
this site that no page shows. Its name and the repository that holds the PDF are the Actions secrets `CV_LINK_NAME` and
`CV_LINK_REPO`; do not write them in code, commits or issues. The deploy copies the PDF into the site after the checks; an
scheduled job (every 15 minutes, but GitHub skips many runs) publishes again when the owner has replaced the PDF; to update at
once: `gh workflow run cv-link.yml --ref main -R JChung-Research/j-chung.kr`. If the repository cannot be read, the PDF that is online
stays. To change the address: `gh secret set CV_LINK_NAME`, then run the deploy workflow. The link also works in the
offline version, never in the preview.

**Visitor statistics**: GoatCounter only, and the numbers are private. The owner decided against Google Analytics on 2026-12-31, because
it needs a cookie notice and a privacy page. GoatCounter counts every page without cookies, and also the four CV redirects and
the CV link (`src/lib/count-visit.mjs`: sent just before the redirect, and it must never stop it). For a local build that
matches the live site, set `GOATCOUNTER_CODE` as in the repository variable.

**Add a video** (`src/data/videos.yml`; it appears in the "Demo" section of its theme page, click to play):

```yaml
- id: newdemo                      # anchor becomes #video-newdemo
  youtube: AbCdEfGhIjK             # the part after youtu.be/
  title: Title as on YouTube
  short: A few words               # used in "Video:" links on the homepage project cards
  length: "1:30"
  date: "2027-03"
  line: What the video shows, in one sentence.
  theme: human-building-interaction
```

Save the poster as `public/images/videos/<youtube>.jpg` (from `https://i.ytimg.com/vi/<youtube>/maxresdefault.jpg`).
To link it from a project card, add `video: newdemo` to the entry in `src/data/recent.yml`.

**Contact form**: `/contact/` is the owner's original Formspree form from the old site (form ID in
`src/data/profile.yml`, `contact_form.key`; fields email, name, subject, message; inbox subject "New Contact Form
Submission"). The form ID is public by design; the delivery address lives in the Formspree account. Formspree's
reCAPTCHA is off for this form (with it on, Formspree rejected every message); with JS the form sends in place
and confirms under the button, without JS it posts to Formspree's thank-you page. Empty
key = the page shows a short note instead of the form.

**Teaching** (`src/data/teaching.yml`): items carry `section: programming | university | mentoring | service`;
programming comes first. A teaching assistant "helped teach" or was "assisting the classroom teacher", never "taught"
or "instructor"; nothing is "instructor of record"; never "led" or "managed". Other roles keep the CV's title (e.g. the
CV's "Workshop Instructor"). The page's last section, Service, lists the juries (`service.yml`, `kind: jury`) first, then
the `section: service` items, then the career panel, which stays in `talks.yml` and is linked.

**Instagram** (`.github/workflows/instagram.yml`, `scripts/instagram-sync.mjs`): every Monday the workflow renews
the Instagram token, copies the latest 16 posts **tagged #designwork** (the owner's choice: every tagged post shows) (the owner tags a post by putting
#designwork in its caption; captions are read only for that test) as 640 px JPEGs without metadata, and, when they changed, commits them
and dispatches the deploy workflow (a push with the workflow's own token does not trigger deploys). The site build
never calls Instagram: if the job fails, the last copied posts stay. Captions are not copied; a tile's alt text is the
post's own Instagram alt text, or "Instagram post, Month YYYY". Secret: `INSTAGRAM_TOKEN`, the owner's system user token from the Meta App Dashboard
("API setup with unified login", section 2, Generate token; starts with EAA, never expires, no renewal). A 60-day
Instagram token (IG..., older apps) also works but then needs `SECRETS_PAT` (fine-grained GitHub token, this
repository only, "Secrets: Read and write") so the job can store the renewed token.
Run it by hand: Actions > Copy Instagram posts > Run workflow. If the token has expired, generate a new one in the
Meta dashboard and paste it into the `INSTAGRAM_TOKEN` secret. Without the secret the job finishes quietly; a post that cannot be
copied is skipped; a snapshot that fails `npm run check` is not committed. `IG_API_BASE` points the script at a local
stub API for testing.

**Design work** (`src/data/design.yml`; /design/ shows three areas: `interfaces`, `computational`, `architecture`):
only the owner's own work, never the drawings generated for this site. Prepare each image with
`node scripts/prepare-image.mjs <original> <name>` (writes `public/images/design/<name>.jpg`, at most 1400 px, no
metadata); keep the original outside the repo, and `git rm` an image you drop from design.yml (the check does not flag
unused files, and public/ is served as is). One to six images per entry: a wide image (at least 1.6 times as wide as
tall) takes a full line, narrower ones pair up side by side (always stacked on phones). An entry with a `software` id
and no `text` uses the software description.
Record every sentence's source in `research/compare-2026-11-01-stage2/source-check.md`.

**Stub pages** use `src/layouts/Stub.astro` (none at the moment). Replace a stub with a real page in the
inner-page style of `src/pages/research/grid-interactive-efficient-buildings.astro` (the three theme pages, Software,
Publications and Talks follow it). Each theme page features one tool by id (`softwareById(...)` in the page).

After any change: `npm run check`, look at the page with `npm run dev`, then commit.
