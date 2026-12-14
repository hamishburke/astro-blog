# Move hamishburke.com from Netlify onto Hamish's AWS account as a static site

This ExecPlan is a living document. The sections `Progress`, `Surprises & Discoveries`, `Decision Log`, and `Outcomes & Retrospective` must be kept up to date as work proceeds. It is maintained in accordance with `PLANS.md` at the repository root.


## Purpose / Big Picture

Today hamishburke.com is built and served by Netlify, which also runs eight request-time routes, stores their data in Netlify Blobs, runs a markdown edge function and runs a nightly insights job. After this plan the site is a purely static site on Hamish's own AWS account (ap-southeast-2, account ending 2486): files in a private S3 bucket behind CloudFront, deployed through the `hosting-infra` package (`github:hamishburke/hosting-infra`) exactly like bedroomlayout.app and kitawebsite. There is no server code, no database and no scheduled job to run, pay for or keep secure.

Success is observable: `curl -sI https://hamishburke.com/work` answers 200 with `x-cache: ... from cloudfront`; a request with `Accept: text/markdown` answers the `.md` twin; `/projects` answers 301 and `/projects/otto` answers 410; the contact and reading pages offer an email link instead of a form; and Netlify is switched off.


## Progress

- [x] (14/12/2026 17:45 NZDT) Read both repositories and chose the hosting shape.
- [x] (14/12/2026 17:55 NZDT) Reviewed every request-time route and cut all eight (Decision Log). Plan rewritten as static-only.
- [ ] Milestone 1: `hosting-infra` learns `file` routing, a redirect table, markdown negotiation and extra headers.
- [ ] Milestone 2: remove the server routes and everything that only they used.
- [ ] Milestone 3: static site deployed to CloudFront by GitHub Actions, checked on its `*.cloudfront.net` address.
- [ ] Milestone 4: Sanity publish triggers a delayed build and deploy.
- [ ] Milestone 5: DNS cutover and Netlify switched off.


## Surprises & Discoveries

- `build: { format: 'file' }` writes `dist/work.html`, not `dist/work/index.html`. The `StaticSite` construct's `directory` routing rewrites `/work` to `/work/index.html`, so it would 404 every page on this site. A third routing mode is needed.
- `src/pages/api/codex-contribute.ts` also exports `prerender = false`, so there were eight request-time routes, not the seven `AGENTS.md` lists. It answers 503 unless `CODEX_CONTRIBUTIONS_ENABLED` is `true`, so it serves nobody today.
- Analytics already go to Umami Cloud from the browser. `/api/collect`, the session store, `cal-webhook`, the nightly `session-insights` function and `/stats` are a second, first-party analytics system built beside it, and they account for most of the server code, the rate limiter, the blob stores and three of the five secrets.


## Decision Log

- Decision: the site has no request-time routes at all. Each of the eight is cut as follows.
  `/api/codex-contribute` is deleted: it is switched off and fails closed, so nothing changes for a visitor.
  `/api/collect`, `/api/cal-webhook`, `/stats` and `netlify/functions/session-insights.mts` are deleted together. Umami Cloud keeps page views, events and the booking-link click; Cal.com's own dashboard shows completed bookings. What is lost is the nightly AI-written summary of session sequences on `/stats`.
  `/api/contact` and `/contact/sent` become a `mailto:` link to `CONTACT_EMAIL` (already rendered on the sent page today). What is lost is the one-field "leave your email and I'll get in touch" form; a visitor now writes the email themselves.
  `/api/recommend` and `/reading/sent` become a `mailto:` link with the subject prefilled as a book recommendation. What is lost is anonymity: the recommender's address is visible to Hamish.
  Rationale: Hamish asked for the fewest moving parts. With no server routes the site needs no Lambda, no Function URL, no DynamoDB, no S3 data bucket, no Parameter Store secrets, no scheduler, no rate limiter and no Anthropic or Resend key, and the `StaticSite` construct built for his other sites covers almost all of it. Any one of the forms can come back later as a single small Lambda if it turns out to be missed; that is additive and does not change this design.
  Alternatives considered: the first version of this plan kept all eight routes in one Lambda (`@astrojs/node` behind a Function URL) with S3 and DynamoDB replacing Netlify Blobs. Rejected as too many moving parts for what the routes do. A third-party form service (Formspree, Web3Forms) would keep the forms with no server, but adds a party that sees visitor input, a CSP `form-action` exception and an account to manage; `mailto:` does the job at a personal site's volume.
  Date/Author: 14/12/2026, Claude, at Hamish's request to keep it simple.

- Decision: legacy redirects and markdown negotiation move into the CloudFront Function that `StaticSite` already runs on every request.
  Rationale: both decide on the request alone (path, `Accept` header), which is what a viewer-request function (a small script CloudFront runs before it looks in its cache) is for. It runs at every edge location in under a millisecond. The redirect table is about 45 rules, well inside the function's 10 KB code limit. Because the function runs before the cache lookup, a markdown request rewritten to `/work.md` is cached under that key and never mixes with the HTML. The `x-markdown-tokens` header cannot be computed without the body, so it is dropped.
  Date/Author: 14/12/2026, Claude.

- Decision: Sanity's publish webhook triggers a GitHub Actions `repository_dispatch`; the workflow waits five minutes, then builds and deploys, in a concurrency group so a burst of publishes becomes one build.
  Rationale: the Sanity CDN race in `AGENTS.md` is a timing problem that Netlify's build hook cannot solve because it builds immediately. A workflow can sleep first.
  Date/Author: 14/12/2026, Claude.

- Decision: DNS stays on Cloudflare (DNS only, grey cloud) and the certificate is validated by CNAME, as in the `hosting-infra` runbook.
  Date/Author: 14/12/2026, Claude.


## Outcomes & Retrospective

Nothing implemented yet.


## Context and Orientation

The blog (`hamishburke/astro-blog`) is an Astro 7 site. `astro.config.ts` sets `output: 'static'`, `build: { format: 'file' }` and `trailingSlash: 'never'`, with the `@astrojs/netlify` adapter. Every content page is written to an HTML file at build time from Sanity (the headless CMS, project id `qnuj1c4o`). `scripts/build-markdown.ts` then writes a `.md` twin beside each page.

The eight routes being removed are `src/pages/api/collect.ts`, `src/pages/api/recommend.ts`, `src/pages/api/contact.ts`, `src/pages/api/cal-webhook.ts`, `src/pages/api/codex-contribute.ts`, `src/pages/reading/sent.astro`, `src/pages/contact/sent.astro` and `src/pages/stats.astro`. Their helpers live in `src/server/` and their browser side in `src/client/analyticsTracker.ts`, `src/client/bookingRef.ts`, `src/components/ContactForm.astro` and the recommendation form in `src/pages/reading/index.astro`. Netlify-only files are `netlify/edge-functions/markdown.ts`, `netlify/functions/session-insights.mts` and `netlify.toml` (headers, cache rules, every legacy redirect).

`hamishburke/hosting-infra` is a CDK library (AWS Cloud Development Kit: TypeScript that compiles to CloudFormation templates). It exports `StaticSite` (private S3 bucket, CloudFront distribution, a CloudFront Function for routing and `www` redirects, security headers, a GitHub OIDC deploy role that can touch only this site), `CloudFrontCertificateStack` (TLS certificate in us-east-1, where CloudFront requires it) and `PlatformStack` (shared logs bucket, budget alarm, GitHub OIDC provider). Its `RUNBOOK.md` covers deploying those; the platform stack must exist before Milestone 3.


## Plan of Work

Milestone 1 changes `hosting-infra` only. In `src/viewer-request.ts` add a `file` routing mode: `/` maps to `/index.html`, and any path whose last segment has no extension gets `.html` appended. Add an optional `redirects` table (exact path to `{ to, status }`) checked before routing; a 301 or 302 returns a `location` header, and a 410 is returned by the function itself with a short body, because rewriting to `/410.html` would come back from S3 as a 200. Add an optional `markdownNegotiation` flag: when `Accept` contains `text/markdown` and the path has no extension, rewrite to the `.md` twin. Teach `StaticSite` to pass these through and to take extra response headers (the blog needs `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, HSTS with `includeSubDomains`, a wider `Permissions-Policy`, and a CSP header of only `frame-ancestors 'none'`, because the full policy is a per-page meta element). Unit-test in `test/viewer-request.test.ts` the way the existing routing modes are tested. Tag a release.

Milestone 2 changes the blog only, and Netlify keeps serving it throughout. Delete the eight routes, `netlify/functions/`, the now-unused `src/server/` modules and their tests, the analytics tracker and booking-ref client code, and replace the two forms with `mailto:` links whose visible text and subject come from Sanity fields (every visitor-facing sentence lives in Sanity). Remove `@netlify/blobs`, `@netlify/functions` and `@anthropic-ai/sdk` (ask first: dependency change). Keep `@astrojs/netlify` and the edge function until Milestone 5 so the live site is unchanged. `pnpm run build`, `pnpm run test` and `pnpm exec knip` must pass. Update `AGENTS.md` and `ARCHITECTURE.md` in the same commit: no server routes remain.

Milestone 3 adds `infra/` to the blog with a CDK app: one certificate stack and one site stack using `StaticSite` with `routing: 'file'`, `markdownNegotiation: true` and the redirect table. The redirect table lives in one TypeScript file that both the stack and `tests/redirects.test.ts` import, so the test keeps asserting every target exists in the build. A GitHub Actions workflow builds and uploads `dist/` with the cache rules from `netlify.toml` (`/_astro/*` immutable for a year, `/media/*` a week, everything else revalidate, `.md` files with content type `text/markdown; charset=utf-8`), then invalidates the distribution.

Milestone 4: a Sanity webhook on publish calls GitHub's `repos/hamishburke/astro-blog/dispatches` endpoint with a fine-grained token limited to this repository. The deploy workflow listens for that event, sleeps 300 seconds, then builds and deploys.

Milestone 5 is the cutover from the `hosting-infra` runbook: point the apex and `www` CNAMEs at CloudFront in Cloudflare (grey cloud), verify, wait a day, remove the domain from Netlify, delete the Netlify site and the Sanity webhook that calls Netlify's build hook, then remove `netlify.toml`, `netlify/`, `@astrojs/netlify` and `@netlify/edge-functions` and set the Astro config to no adapter.


## Concrete Steps

Every command that deploys, changes DNS, Cloudflare, Sanity webhooks or Netlify is Hamish's to run. From the blog's repository root, once Milestone 1 is tagged and the platform stack exists:

    cd infra
    pnpm install
    pnpm test
    npx cdk deploy --all

Copy the site stack's outputs into GitHub as in the `hosting-infra` runbook (`AWS_DEPLOY_ROLE_ARN` secret, `AWS_SITE_BUCKET` and `AWS_DISTRIBUTION_ID` variables), then run the deploy workflow by hand.


## Validation and Acceptance

Against the `DistributionDomainName` output (`D=https://dxxxx.cloudfront.net`):

    curl -sI $D/work | head -1                                   # HTTP/2 200
    curl -sI $D/projects | grep -iE '^HTTP|location'             # 301, location /work
    curl -sI $D/projects/otto | head -1                          # 410
    curl -sI $D/api/collect | head -1                            # 404: no server routes
    curl -sI $D/nope | head -1                                   # 404
    curl -s  $D/work -H 'Accept: text/markdown' | head -3        # markdown, not HTML
    curl -sI $D/_astro/<any file> | grep -i cache-control        # max-age=31536000, immutable

Open `/`, `/work`, `/reading` and a post in a browser on that address and check the console shows no CSP errors, the theme toggle works, and the email links open a mail client with the right subject. `pnpm run test` and `pnpm run build` pass after every milestone.


## Idempotence and Recovery

Milestones 1 to 4 are invisible to visitors except for Milestone 2's form change: Netlify keeps serving hamishburke.com until the DNS records change, so the AWS stacks can be deleted and redeployed freely, and the site bucket defaults to `RemovalPolicy.RETAIN`. Rollback after Milestone 5 is putting the Cloudflare records back, which works until the Netlify site is deleted, so that waits a day. Milestone 2 deletes code paths, not data: the Netlify Blobs contents (sessions, recommendations, reports) stay in Netlify until the site is deleted. If Hamish wants the stored book recommendations, he copies them from `/stats` before Milestone 2 deploys.


## Interfaces and Dependencies

In `hosting-infra`, `src/viewer-request.ts`:

    export type Routing = 'spa' | 'directory' | 'file';
    export interface ViewerRequestOptions {
      readonly routing: Routing;
      readonly primaryHost?: string;
      readonly redirectHosts?: readonly string[];
      readonly redirects?: Readonly<Record<string, { to: string; status: 301 | 302 | 410 }>>;
      readonly markdownNegotiation?: boolean;
    }

`StaticSiteProps` gains `redirects`, `markdownNegotiation` and `extraHeaders?: Readonly<Record<string, string>>`.

In the blog, new dev dependencies under `infra/` only: `aws-cdk`, `aws-cdk-lib`, `constructs`, and `hosting-infra` pinned to a tag. Removed: `@netlify/blobs`, `@netlify/functions`, `@anthropic-ai/sdk` (Milestone 2), then `@astrojs/netlify` and `@netlify/edge-functions` (Milestone 5). No new runtime dependencies.

Rough running cost: inside CloudFront's always-free allowance plus a few cents of S3. I haven't verified this against current AWS pricing.
