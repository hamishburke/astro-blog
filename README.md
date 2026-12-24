# Hamish Burke

The personal site at [hamishburke.com](https://hamishburke.com). The homepage
pairs a selection of Hamish’s software, research and writing with a working
preview. Select The City to see the office, or open the Home Lab study to
read the report. The HB mark and name animate independently of reading and
scrolling. Phones, coarse pointers and reduced motion start on stills. It is built from Sanity content and served
from S3 through CloudFront on AWS (see [infra](infra/README.md)).

## Run locally

Use Node 22.12 or newer and pnpm 10. The public Sanity project ID is in the
example environment. No API token is required. Building reads the published
dataset and downloads its public PDFs, so it needs network access.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm run dev
```

Open [localhost:4321](http://localhost:4321). Use `pnpm run dev --port 4322`
for a second instance. Restart dev after editing a cached Sanity singleton.

`SANITY_PROJECT_ID` is validated when the config loads, so a missing `.env`
fails before Astro starts. The id is public (`qnuj1c4o`); it is also in
CI and the deploy workflow.

## Finding things

- `/` renders every selected item as ordinary linked HTML. The gallery enhances
  those links into a single open preview. The City leads when it qualifies.
- `/work` is the Index. Try `/work?q=restore+playbook`. The browser searches
  titles, summaries, dates, topics and related links locally. The query travels
  with the URL. Related pieces appear with their project, and a matching
  article can surface independently. The optional All menu retains
  `?type=writing` and `?type=work`. The old `/writing` fallback and chronological
  topic archives remain available.
- `/work/[slug]`, `/posts/[slug]` and `/reports/[slug]` share a return path.
  Longer stories link to their rendered section headings. Reports have a
  keyboard-controlled PDF viewer and a direct download. The source is Sanity,
  with a verified static copy for the viewer to avoid cross-origin failures.
- `/reading` links covers to individual books, including titles sharing a note.
  An empty Reading now section leads to the recommendation form.
- `/about`, `/contact` and `/cv` cover background, contact and the archived
  academic CV. The PDF predates Alphero. LinkedIn carries current experience.
- `/edit` is the AWS-only phone editor. It shares the published book, project
  and About contracts with the public site. See [infra](infra/README.md) for
  setup, credentials and the separate Lambda.
- The calculators, report-file preview, answer rendering demo, legal pages
  and Hermes pages are part of the same static build.

## Verification

```sh
pnpm run test
pnpm run build
pnpm run test
pnpm run check
pnpm run studio:build
pnpm run preview
```

The build checks Astro types, produces HTML and generates Markdown from
each main element. Run tests again afterwards to include output and redirect
checks. Single test files run with `pnpm exec tsx --test tests/feed.test.ts`.
Keep tests directly in `tests/`. The check command also runs Knip.

Preview serves the static build on port 4321 (override with `PORT`). It
supports pretty URLs, PDF workers and direct Markdown files. Production
redirects, form handlers, the phone editor and Accept negotiation require their
hosting environment. Unit tests use simulated submissions.

## Content and publishing

Sanity Studio runs with `pnpm run studio:dev`. Its schemas live in
`src/sanity/schemaTypes/`. New optional labels on `workIndexPage.combined`
are `indexLabel` and `searchLabel`. Neither requires a content migration.
[Copy proposals](docs/overhaul/content-proposals.md) are for approval and do
not change the published dataset. Legal copy stays versioned in this repo.

Publishing reaches the live site through a Sanity webhook that starts the AWS
deploy workflow. The webhook is configured in Sanity, not here.

Redirects live in `infra/redirects.ts`. RSS, robots, sitemap, llms.txt and
Markdown twins are generated at build time. The CloudFront edge function
handles legacy redirects and Markdown requests.

The contact and recommendation endpoints use Resend. The email recipient is
`CONTACT_EMAIL` in `src/site/config.ts`. Set `RESEND_API_KEY` and
`NOTIFICATION_FROM` only in runtime configuration or the corresponding AWS
SSM parameters. A missing key produces a delivery failure. The public
handlers store no submissions. Native forms use the sent and failed pages,
and JavaScript uses the JSON responses.

## Maintenance

- `pnpm run icons` regenerates the icons and default share image.
- `pnpm run studio:deploy` publishes Studio. It is separate from building it.
- `pnpm run migrate <mode> --dry-run` previews the legacy migration.
  Subtractive mode deletes old data. Review the backup and explicit write
  acknowledgement requirements in [AGENTS.md](AGENTS.md) before any write.
- [Architecture](ARCHITECTURE.md) documents content boundaries, ranking,
  metadata, security policy and runtime behaviour. [PLANS.md](PLANS.md)
  covers larger implementation plans.
