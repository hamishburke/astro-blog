# Move hamishburke.com from Netlify onto Hamish's AWS account: a static site plus one forms function

This ExecPlan is a living document. The sections `Progress`, `Surprises & Discoveries`, `Decision Log`, and `Outcomes & Retrospective` must be kept up to date as work proceeds. It is maintained in accordance with `PLANS.md` at the repository root.


## Purpose / Big Picture

Today hamishburke.com is built and served by Netlify, which also runs eight request-time routes, stores their data in Netlify Blobs, runs a markdown edge function and runs a nightly AI insights job, alongside Umami Cloud analytics in the browser. After this plan the site is static files in a private S3 bucket behind CloudFront on Hamish's own AWS account (ap-southeast-2, account ending 2486), deployed through the `hosting-infra` package (`github:hamishburke/hosting-infra`) like his other sites. The only code that runs per request is one small Lambda function that receives the contact form and the book recommendation form and emails them to Hamish. There is no analytics, no database and no scheduled job.

Success is observable: `curl -sI https://hamishburke.com/work` answers 200 with `x-cache: ... from cloudfront`; a request with `Accept: text/markdown` answers the `.md` twin; `/projects` answers 301 and `/projects/otto` answers 410; submitting either form on the site, with or without JavaScript, delivers an email to Hamish and shows the success message; no request goes to `umami.is`; and Netlify is switched off.


## Progress

- [x] (14/12/2026 17:45 NZDT) Read both repositories and chose a first hosting shape (superseded, see Decision Log).
- [x] (14/12/2026 17:55 NZDT) Reviewed every request-time route at Hamish's request to keep it simple.
- [x] (14/12/2026 17:50 NZDT) Hamish decided: keep the contact and book recommendation forms as real forms, cut everything else, remove Umami.
- [x] (14/12/2026 18:30 NZDT) Milestone 1 written: `hosting-infra` branch `claude/project-thread-c6wvvz`, commit `9dc021b`, 29 tests passing. Needs merging with a merge commit and tagging `v0.2.0`.
- [x] (14/12/2026 18:30 NZDT) Milestone 2 written: cut routes, Umami and the insights job removed; sent and failed pages prerendered; privacy page rewritten.
- [x] (14/12/2026 18:30 NZDT) Milestones 3 and 4 written: `infra/` CDK app (`BlogCertificate`, `BlogSite` with the forms Lambda), `.github/workflows/deploy-aws.yml`. Synthesised and tested locally; not deployed.
- [x] (14/12/2026 18:30 NZDT) Milestone 5 written as runbook steps (Sanity webhook to `repository_dispatch`) and handled by the deploy workflow.
- [x] (by 16/12/2026) Hamish ran `infra/README.md` steps 0 to 10. hamishburke.com answers from CloudFront, `www` redirects to the apex, markdown negotiation and `/edit` work, and a Sanity publish has deployed through `repository_dispatch`.
- [x] (17/12/2026) Hamish deleted the Netlify site and its Sanity build-hook webhook (step 11).
- [x] (17/12/2026) Milestone 6 clean-up: `netlify.toml`, `netlify/`, the two Astro API routes, `@astrojs/netlify` and `@netlify/edge-functions` removed; Astro builds with no adapter; `markdownTwin` moved to `src/site/markdown.ts`; the redirect tests check `infra/redirects.ts` alone.

## Surprises & Discoveries

- `build: { format: 'file' }` writes `dist/work.html`, not `dist/work/index.html`. The `StaticSite` construct's `directory` routing rewrites `/work` to `/work/index.html`, so it would 404 every page on this site. A third routing mode is needed.
- `src/pages/api/codex-contribute.ts` also exports `prerender = false`, so there were eight request-time routes, not the seven `AGENTS.md` lists. It answers 503 unless `CODEX_CONTRIBUTIONS_ENABLED` is `true`, so it serves nobody today.
- CloudFront Origin Access Control (CloudFront signing its requests so the origin can refuse anyone else) cannot be used in front of a Lambda Function URL for these forms. AWS requires a POST through it to carry an `x-amz-content-sha256` header holding a hash of the body, and a browser's form submission never sends one.
- `submissionBody` in `src/server/submission.ts` compares the `Origin` header with `new URL(request.url).origin`. Behind CloudFront, the function sees its own `*.lambda-url.ap-southeast-2.on.aws` host, so every real submission would fail that check. It must compare against `SITE_URL` from `src/site/config.ts` instead.
- CloudFront custom error responses apply to the whole distribution. `StaticSite` turns 403 and 404 into the HTML 404 page, so the forms function must never answer 403 or 404, or a JSON client would get HTML. The origin check above answers 403 today; it changes to 400.


## Decision Log

- Decision: keep the contact form and the book recommendation form as real forms, cut everything else that runs per request, and remove Umami.
  `/api/codex-contribute` is deleted (switched off already). `/api/collect`, `/api/cal-webhook`, `/stats`, `netlify/functions/session-insights.mts`, `src/client/analyticsTracker.ts` and `src/client/bookingRef.ts` are deleted together, with the Umami script and its CSP entries. Hamish never looks at the analytics and does not want the nightly AI summary. Cal.com's own dashboard still shows bookings.
  Rationale: Hamish's decision on 14/12/2026, after asking for the fewest moving parts.
  Date/Author: 14/12/2026, Hamish.

- Decision: one Lambda function serves both forms, written as a plain handler rather than through Astro.
  Rationale: with the `sent` pages made static (next decision), nothing per request needs Astro components, so Astro can build with no adapter and the server side is two small POST handlers. A plain handler bundled by CDK's `NodejsFunction` (which runs esbuild over one entry file) reuses `src/server/contact.ts`, `src/server/recommendations.ts`, `src/server/submission.ts` and `src/server/email.ts` unchanged except for the origin check. It is a few kilobytes, starts in well under a second, and costs nothing at this volume. One function rather than two because both forms share every dependency and every setting.
  Date/Author: 14/12/2026, Claude.

- Decision: the two `sent` pages become prerendered pages, one per outcome, instead of reading `?state=` at request time.
  Rationale: a prerendered page cannot read the query string. Without JavaScript, a form posts natively and the function answers 303 to `/contact/sent` or `/contact/failed` (and `/reading/sent` or `/reading/failed`); with JavaScript, the forms already post with `fetch` and show the outcome in-page, so these pages are only the no-JavaScript path. The copy still comes from the same Sanity singletons. The separate "limited" outcome goes, because there is no rate limiter any more (next decision); a throttled request shows the failure page.
  Date/Author: 14/12/2026, Claude.

- Decision: no rate limiter and no stored submissions. Abuse is bounded by the function's reserved concurrency (2) and the existing honeypot field; each submission is an email and nothing else.
  Rationale: the old limiter needed a writable store for its counters, which is the single biggest moving part left. Reserved concurrency caps how many copies of the function can run at once, so a flood is throttled by Lambda itself and cannot run up a bill; Resend's own sending limits cap the email side. Recommendations were also stored for `/stats`, which is gone, so the email is the record. If spam ever becomes a real problem, Cloudflare Turnstile on the forms is the next step, not a database.
  Date/Author: 14/12/2026, Claude.

- Decision: the function is reached at `/api/*` on the site's own CloudFront distribution through a Lambda Function URL with auth type `NONE`. CloudFront adds a secret header (`x-origin-verify`) on that behaviour, and the function rejects any request without it.
  Rationale: same domain means no CORS and the CSP `form-action 'self'` and `connect-src 'self'` keep working. A Function URL is free; API Gateway's HTTP API would work too but adds a resource and a per-request charge for features not used here. Origin Access Control would be the cleaner lock, but it cannot sign browser POSTs (Surprises). The shared header stops people calling the Function URL directly and skipping CloudFront. The header value lives in SSM Parameter Store and is passed to CloudFront and the function at deploy time.
  Date/Author: 14/12/2026, Claude.

- Decision: keep Resend for email. The API key and sender address live in SSM Parameter Store as SecureString parameters, read once when the function starts.
  Rationale: Resend already works and is already verified for the domain. Amazon SES would keep everything in AWS, but needs domain verification and a request to leave its sandbox before it can send to anyone, which is more setup for the same result. Parameter Store standard parameters are free.
  Date/Author: 14/12/2026, Claude.

- Decision: legacy redirects and markdown negotiation move into the CloudFront Function that `StaticSite` already runs on every request.
  Rationale: both decide on the request alone (path, `Accept` header), which is what a viewer-request function (a small script CloudFront runs before it looks in its cache) is for. The redirect table is about 45 rules, well inside the function's 10 KB code limit. Because the function runs before the cache lookup, a markdown request rewritten to `/work.md` is cached under that key and never mixes with the HTML. The `x-markdown-tokens` header cannot be computed without the body, so it is dropped.
  Date/Author: 14/12/2026, Claude.

- Decision: Sanity's publish webhook triggers a GitHub Actions `repository_dispatch`; the workflow waits five minutes, then builds and deploys, in a concurrency group so a burst of publishes becomes one build.
  Rationale: the Sanity CDN race in `AGENTS.md` is a timing problem that Netlify's build hook cannot solve because it builds immediately. A workflow can sleep first.
  Date/Author: 14/12/2026, Claude.

- Decision: builds read Sanity's live API instead of its edge CDN, and the workflow no longer waits five minutes. This replaces the wait in the decision above.
  Rationale: the wait existed only because the CDN purges late. A build makes a handful of queries, so the CDN saved nothing, and every publish took about six minutes to appear.
  Date/Author: 15/12/2026, Claude.

- Decision: DNS stays on Cloudflare (DNS only, grey cloud) and the certificate is validated by CNAME, as in the `hosting-infra` runbook.
  Date/Author: 14/12/2026, Claude.

- Superseded: the first version of this plan kept all eight routes on one Lambda running Astro (`@astrojs/node`), with S3 and DynamoDB replacing Netlify Blobs and EventBridge Scheduler for the nightly job. Replaced because Hamish asked for the fewest moving parts and does not use the analytics.
  Date/Author: 14/12/2026, Claude.


## Outcomes & Retrospective

14/12/2026: everything that can be done without AWS credentials is written and
tested. The ordered deploy and cutover steps are in `infra/README.md`. Two
discoveries changed the code rather than the plan: the forms' origin check now
accepts `SITE_URL` (behind CloudFront the request URL is the Lambda's), and a
new-account Lambda concurrency limit of 10 forbids reserving any, so the cap is
a context flag (`-c formsConcurrency=0`).

17/12/2026: done. The site is served only by AWS and Netlify is gone. The
forms were not submitted end to end as part of the clean-up; that check is
Hamish's, with a real message.


## Context and Orientation

The blog (`hamishburke/astro-blog`) is an Astro 7 site. `astro.config.ts` sets `output: 'static'`, `build: { format: 'file' }` and `trailingSlash: 'never'`, with the `@astrojs/netlify` adapter. Every content page is written to an HTML file at build time from Sanity (the headless CMS, project id `qnuj1c4o`). `scripts/build-markdown.ts` then writes a `.md` twin beside each page.

The forms: `src/components/ContactForm.astro` posts to `/api/contact` (`src/pages/api/contact.ts`), and the form in `src/pages/reading/index.astro` posts to `/api/recommend` (`src/pages/api/recommend.ts`). Both accept a native form post (answered with a 303 redirect) or a JSON `fetch` (answered with JSON), using helpers in `src/server/submission.ts`, and send mail through Resend in `src/server/email.ts`. Their no-JavaScript landing pages are `src/pages/contact/sent.astro` and `src/pages/reading/sent.astro`.

Being removed: `src/pages/api/collect.ts`, `src/pages/api/cal-webhook.ts`, `src/pages/api/codex-contribute.ts`, `src/pages/stats.astro`, `netlify/functions/session-insights.mts`, `src/client/analyticsTracker.ts`, `src/client/bookingRef.ts`, and the `src/server/` modules only they use (`analytics.ts`, `blobs.ts`, `codexReports.ts`, `rateLimit.ts`, `sessionStore.ts`, `statsAuth.ts`, `timingSafe.ts`, and the store parts of `recommendations.ts`). Umami appears in `src/layouts/Base.astro`, `src/site/config.ts` and the CSP in `astro.config.ts`. Netlify-only files are `netlify/edge-functions/markdown.ts` and `netlify.toml` (headers, cache rules, every legacy redirect).

`hamishburke/hosting-infra` is a CDK library (AWS Cloud Development Kit: TypeScript that compiles to CloudFormation templates). It exports `StaticSite` (private S3 bucket, CloudFront distribution, a CloudFront Function for routing and `www` redirects, security headers, a GitHub OIDC deploy role that can touch only this site), `CloudFrontCertificateStack` (TLS certificate in us-east-1, where CloudFront requires it) and `PlatformStack` (shared logs bucket, budget alarm, GitHub OIDC provider). Its README lists "a shared forms Lambda" as a later phase. `StaticSite` exposes its `distribution`, so a site stack can add a behaviour for `/api/*` without changing the construct.


## Plan of Work

Milestone 1 changes `hosting-infra` only. In `src/viewer-request.ts` add a `file` routing mode: `/` maps to `/index.html`, and any path whose last segment has no extension gets `.html` appended. Add an optional `redirects` table (exact path to `{ to, status }`) checked before routing; a 301 or 302 returns a `location` header, and a 410 is returned by the function itself with a short body, because rewriting to `/410.html` would come back from S3 as a 200. Add an optional `markdownNegotiation` flag: when `Accept` contains `text/markdown` and the path has no extension, rewrite to the `.md` twin. Teach `StaticSite` to pass these through and to take extra response headers (the blog needs `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, HSTS with `includeSubDomains`, a wider `Permissions-Policy`, and a CSP header of only `frame-ancestors 'none'`, because the full policy is a per-page meta element). Unit-test in `test/viewer-request.test.ts` the way the existing routing modes are tested. Tag a release.

Milestone 2 changes the blog only, and Netlify keeps serving it throughout. Delete the files listed above as being removed, with their tests. Remove Umami from `Base.astro`, `config.ts` and the CSP. Replace `contact/sent.astro` and `reading/sent.astro` with prerendered success and failure pages, and point `submissionRedirect` at them. Change the origin check in `submissionBody` to compare against `SITE_URL` and answer 400. Remove `@netlify/blobs`, `@netlify/functions` and `@anthropic-ai/sdk` (ask first: dependency change). The two form routes stay on Netlify until Milestone 6 so the live forms keep working. `pnpm run build`, `pnpm run test` and `pnpm exec knip` must pass. Update `AGENTS.md` and `ARCHITECTURE.md` in the same commit.

Milestone 3 adds `infra/` to the blog with a CDK app: one certificate stack and one site stack using `StaticSite` with `routing: 'file'`, `markdownNegotiation: true` and the redirect table. The redirect table lives in one TypeScript file that both the stack and `tests/redirects.test.ts` import, so the test keeps asserting every target exists in the build. A GitHub Actions workflow builds and uploads `dist/` with the cache rules from `netlify.toml` (`/_astro/*` immutable for a year, `/media/*` a week, everything else revalidate, `.md` files with content type `text/markdown; charset=utf-8`), then invalidates the distribution.

Milestone 4 adds the forms function. Write `functions/forms.ts`: a Lambda handler that turns the Function URL event into a `Request`, routes `POST /api/contact` and `POST /api/recommend` to the existing handler bodies, rejects anything without the right `x-origin-verify` header with 401, and turns the `Response` back into the Lambda result shape. In the site stack, add a `NodejsFunction` (Node 22, arm64, 256 MB, 10-second timeout, reserved concurrency 2) with read access to the three SSM parameters, a Function URL with auth `NONE`, and a CloudFront behaviour for `/api/*` with caching disabled, `POST` allowed, and an origin request policy that forwards the body, `content-type`, `origin` and the query string. Delete `src/pages/api/contact.ts` and `src/pages/api/recommend.ts` from the Astro build only once the function is live on the CloudFront address. Hamish creates the parameters by hand (`aws ssm put-parameter --type SecureString ...`), so no secret is ever in the repository or a CloudFormation template.

Milestone 5: a Sanity webhook on publish calls GitHub's `repos/hamishburke/astro-blog/dispatches` endpoint with a fine-grained token limited to this repository. The deploy workflow listens for that event, sleeps 300 seconds, then builds and deploys.

Milestone 6 is the cutover from the `hosting-infra` runbook: point the apex and `www` CNAMEs at CloudFront in Cloudflare (grey cloud), verify, wait a day, remove the domain from Netlify, delete the Netlify site and the Sanity webhook that calls Netlify's build hook, then remove `netlify.toml`, `netlify/`, `@astrojs/netlify` and `@netlify/edge-functions` and set the Astro config to no adapter.


## Concrete Steps

Every command that deploys, changes DNS, Cloudflare, Sanity webhooks, SSM parameters or Netlify is Hamish's to run. From the blog's repository root, once Milestone 1 is tagged and the platform stack exists:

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
    curl -sI $D/nope | head -1                                   # 404
    curl -s  $D/work -H 'Accept: text/markdown' | head -3        # markdown, not HTML
    curl -sI $D/_astro/<any file> | grep -i cache-control        # max-age=31536000, immutable

After Milestone 4:

    curl -s -X POST $D/api/recommend -H 'content-type: application/json' -H "origin: $D" -d '{"title":"Test book"}'
                                                                 # {"ok":true,...} and an email arrives
    curl -s -X POST <FunctionUrl>/api/recommend -d '{}' -o /dev/null -w '%{http_code}\n'
                                                                 # 401: the URL refuses requests that skip CloudFront

Then in a browser on the CloudFront address, submit both forms with JavaScript on and again with it off, and check the console shows no CSP errors and no request to `umami.is`. `pnpm run test` and `pnpm run build` pass after every milestone.


## Idempotence and Recovery

Milestones 1 to 5 do not touch what visitors see except Milestone 2's removals: Netlify keeps serving hamishburke.com, forms included, until the DNS records change, so the AWS stacks can be deleted and redeployed freely, and the site bucket defaults to `RemovalPolicy.RETAIN`. Rollback after Milestone 6 is putting the Cloudflare records back, which works until the Netlify site is deleted, so that waits a day. Netlify Blobs contents (sessions, recommendations, reports) stay in Netlify until the site is deleted; if Hamish wants the stored book recommendations, he copies them from `/stats` before Milestone 2 deploys.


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

In the blog, new dev dependencies under `infra/` only: `aws-cdk`, `aws-cdk-lib`, `constructs`, `esbuild` (for `NodejsFunction`), `@types/aws-lambda`, and `hosting-infra` pinned to a tag. The function reads SSM through `@aws-sdk/client-ssm`, which the Node 22 Lambda runtime already includes, so it is marked external in the bundle. Removed: `@netlify/blobs`, `@netlify/functions`, `@anthropic-ai/sdk` (Milestone 2), then `@astrojs/netlify` and `@netlify/edge-functions` (Milestone 6).

Rough running cost: inside the always-free allowances for CloudFront and Lambda, a few cents of S3, nothing for Parameter Store or the Function URL. I haven't verified this against current AWS pricing.
