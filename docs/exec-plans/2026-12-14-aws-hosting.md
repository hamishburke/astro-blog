# Move hamishburke.com from Netlify onto Hamish's AWS account

This ExecPlan is a living document. The sections `Progress`, `Surprises & Discoveries`, `Decision Log`, and `Outcomes & Retrospective` must be kept up to date as work proceeds. It is maintained in accordance with `PLANS.md` at the repository root.


## Purpose / Big Picture

Today hamishburke.com is built and served by Netlify. Netlify also runs the eight request-time routes, stores their data in Netlify Blobs, runs the markdown edge function and runs the nightly insights job. After this plan, the same site is served from Hamish's own AWS account (ap-southeast-2, account ending 2486) through the `hosting-infra` package (`github:hamishburke/hosting-infra`), the same way bedroomlayout.app and kitawebsite are being moved in that package's phase one. A visitor sees no difference. Hamish gains one bill, one deploy model across his sites, and infrastructure he can read and change.

Success is observable: `curl -sI https://hamishburke.com/work` answers 200 with `x-cache: ... from cloudfront`; a markdown request (`-H 'Accept: text/markdown'`) answers the `.md` twin; `/api/collect` accepts a beacon and the nightly job writes a report that `/stats` shows; a legacy URL such as `/projects` answers 301; and Netlify is switched off.


## Progress

- [x] (14/12/2026 04:45 NZDT) Read both repositories and chose the hosting shape (Decision Log).
- [ ] Milestone 1: `hosting-infra` learns `file` routing, a redirect table, markdown negotiation and extra headers.
- [ ] Milestone 2: static site on CloudFront, no server routes (proves routing, headers, redirects).
- [ ] Milestone 3: storage moves off Netlify Blobs behind the existing store interfaces.
- [ ] Milestone 4: server routes on Lambda behind the same distribution.
- [ ] Milestone 5: nightly insights job on EventBridge Scheduler.
- [ ] Milestone 6: Sanity publish triggers a delayed GitHub Actions build and deploy.
- [ ] Milestone 7: DNS cutover and Netlify switched off.


## Surprises & Discoveries

- `build: { format: 'file' }` writes `dist/work.html`, not `dist/work/index.html`. The `StaticSite` construct's `directory` routing rewrites `/work` to `/work/index.html`, so it would 404 every page on this site. A third routing mode is needed.
- CloudFront custom error responses apply to the whole distribution, not one behaviour. `StaticSite` maps 403 and 404 to `/404.html`. Once Lambda sits behind the same distribution, a 401 is safe, but any 403 or 404 a server route returns would be swapped for the HTML 404 page. None of the current routes return 403 or 404 on purpose (`/stats` uses 401 and 503), but this has to be tested rather than assumed.
- `src/pages/api/codex-contribute.ts` also exports `prerender = false`, so there are eight request-time routes, not the seven `AGENTS.md` lists.
- `@astrojs/node` 11.2.0 needs `astro ^7.5.0`; the lockfile has `astro@7.4.4`. A minor Astro bump comes first, and dependency changes are ask-first in this repository.


## Decision Log

- Decision: static HTML on S3 and CloudFront, plus one Lambda function for the eight request-time routes, behind a single CloudFront distribution. Not full server-side rendering on Lambda.
  Rationale: the site is `output: 'static'` and almost every byte is prerendered from Sanity at build time. Rendering every page on Lambda would add a cold start (typically a few hundred milliseconds) to page loads that are currently a CDN cache hit, and would cost money per request for pages that never change between builds. The eight routes are small, low-traffic handlers, which is exactly the shape Lambda bills well for. One distribution means one domain, so the browser sees same-origin requests: no CORS, the existing CSP `connect-src 'self'` and `form-action 'self'` keep working, and cookies on `/stats` stay first-party.
  Date/Author: 14/12/2026, Claude (Hamish delegated the choice).

- Decision: run the request-time routes through Astro's official `@astrojs/node` adapter inside Lambda, rather than a community AWS adapter or rewriting them as hand-written handlers.
  Rationale: `stats.astro`, `reading/sent.astro` and `contact/sent.astro` render HTML through Astro components, so they need Astro at request time; hand-written handlers would mean duplicating the layout. Community AWS adapters lag Astro majors and this site is on Astro 7. `@astrojs/node` is maintained by the Astro team, still prerenders every other page to static files, and produces a plain Node HTTP handler. AWS's Lambda Web Adapter (a Lambda layer that forwards Lambda invocations to an ordinary HTTP server inside the function) runs that handler unchanged. The cost is a slightly larger function than a hand-written one.
  Date/Author: 14/12/2026, Claude.

- Decision: Lambda Function URL as the CloudFront origin, signed with Origin Access Control, rather than API Gateway.
  Rationale: a Function URL is free and has no per-request charge; API Gateway's HTTP API adds about US$1 per million requests and a second set of timeouts and limits, and none of its features (authorisers, usage plans) are used here. With Origin Access Control and the URL's auth type set to `AWS_IAM`, only this distribution can invoke the function, so nobody can call it around CloudFront and its headers. One catch: a POST through OAC to a Function URL must carry a `x-amz-content-sha256` header of the body hash, which browsers do not send. The plan handles this in Milestone 4 by testing it first and, if POSTs fail, falling back to `AuthType NONE` plus a shared secret header that CloudFront adds and the function checks.
  Date/Author: 14/12/2026, Claude.

- Decision: Netlify Blobs becomes an S3 bucket (one prefix per store) for the session, recommendation, codex and insights blobs, and a DynamoDB table for rate-limit counters.
  Rationale: the blob stores are write-once objects listed by prefix and read nightly, which is what S3 is. Rate-limit counters are the opposite: tiny, hot and incremented. DynamoDB's `UpdateItem` with `ADD n :one` increments atomically, which removes the read-modify-write race `src/server/rateLimit.ts` documents, and a TTL attribute deletes expired windows for free, which removes the counter pruning from the nightly job. Both stay inside the always-free allowances at this traffic. The code already talks to small interfaces (`CounterStore`, `RecommendationReadStore`), so the change is new implementations of those interfaces plus `src/server/blobs.ts`.
  Date/Author: 14/12/2026, Claude.

- Decision: secrets (`INSIGHTS_TOKEN`, `CAL_WEBHOOK_SECRET`, `RATE_LIMIT_SALT`, the Resend key and the Anthropic key) live in SSM Parameter Store as SecureString parameters, read once per cold start.
  Rationale: Parameter Store standard parameters are free; Secrets Manager is US$0.40 per secret per month and its rotation feature is not needed. `src/server/secrets.ts` already reads from `process.env`, so the loader fills `process.env` before the handler runs and nothing else changes.
  Date/Author: 14/12/2026, Claude.

- Decision: the legacy redirects and the markdown negotiation move into the CloudFront Function that `StaticSite` already runs on every request.
  Rationale: both decide on the request alone (path, `Accept` header), which is what a viewer-request function is for. It runs in under a millisecond at every edge location and costs about a sixth of Lambda@Edge. The redirect table is about 45 rules, well inside the function's 10 KB code limit. The viewer-request function runs before the cache lookup, so a markdown request rewritten to `/work.md` caches under that key and never pollutes the HTML entry. The `x-markdown-tokens` header cannot be computed without the body; it is set at upload time as object metadata instead, or dropped (Milestone 1 decides).
  Date/Author: 14/12/2026, Claude.

- Decision: Sanity's publish webhook triggers a GitHub Actions `repository_dispatch`; the workflow waits five minutes, then builds and deploys.
  Rationale: the AGENTS.md footgun about the Sanity CDN race is a timing problem that Netlify's build hook cannot solve, because the hook builds immediately. A workflow can simply sleep first, and a concurrency group collapses a burst of publishes into one build.
  Date/Author: 14/12/2026, Claude.

- Decision: DNS stays on Cloudflare (DNS only, grey cloud) and the certificate is validated by CNAME, as in the `hosting-infra` runbook.
  Date/Author: 14/12/2026, Claude.


## Outcomes & Retrospective

Nothing implemented yet.


## Context and Orientation

The blog (`hamishburke/astro-blog`) is an Astro 7 site. `astro.config.ts` sets `output: 'static'`, `build: { format: 'file' }` and `trailingSlash: 'never'`, with the `@astrojs/netlify` adapter. Every content page is written to an HTML file at build time from Sanity (the headless CMS, project id `qnuj1c4o`). `scripts/build-markdown.ts` then writes a `.md` twin beside each page.

Eight routes export `prerender = false` and so run per request: `src/pages/api/collect.ts` (analytics beacons), `src/pages/api/recommend.ts` and `src/pages/api/contact.ts` (form posts), `src/pages/api/cal-webhook.ts` (Cal.com booking webhook), `src/pages/reading/sent.astro`, `src/pages/contact/sent.astro`, the private `src/pages/stats.astro`, and `src/pages/api/codex-contribute.ts`. `AGENTS.md` and `ARCHITECTURE.md` list only seven; correct them when this plan lands. They store data in Netlify Blobs through `src/server/blobs.ts`, `src/server/rateLimit.ts`, `src/server/recommendations.ts`, `src/server/codexReports.ts` and `src/server/sessionStore.ts`. Email goes to Resend over HTTPS (`src/server/email.ts`), which works from anywhere.

Netlify-only pieces: `netlify/edge-functions/markdown.ts` (serves the `.md` twin when `Accept` includes `text/markdown`), `netlify/functions/session-insights.mts` (runs at 15:00 UTC nightly, reads the session store, calls Anthropic, writes a report), and `netlify.toml` (headers, cache rules and every legacy redirect). `src/server/rateLimit.ts` reads the client IP from Netlify's `x-nf-client-connection-ip` header.

`hamishburke/hosting-infra` is a CDK library (AWS Cloud Development Kit: TypeScript that compiles to CloudFormation). It exports `StaticSite` (private S3 bucket, CloudFront distribution, a CloudFront Function for routing and `www` redirects, security headers, a GitHub OIDC deploy role scoped to one site), `CloudFrontCertificateStack` (ACM certificate in us-east-1) and `PlatformStack` (shared logs bucket, budget alarm, GitHub OIDC provider). Its `RUNBOOK.md` covers deploying those; phase one (two other sites) is not yet deployed, and the platform stack must exist before this plan's Milestone 2.

Terms used below. A CloudFront behaviour is a path pattern on a distribution that sends matching requests to a chosen origin with its own cache rules. An origin is where CloudFront fetches from on a cache miss (here the S3 bucket or the Lambda Function URL). Origin Access Control (OAC) is CloudFront signing its requests to an origin so the origin can refuse everyone else.


## Plan of Work

Milestone 1 changes `hosting-infra` only. In `src/viewer-request.ts` add a `file` routing mode that maps `/` to `/index.html` and any extension-less path to `path + '.html'`. Add an optional `redirects` table (exact path to `{ to, status }`, where 410 entries rewrite to `/410.html` and the response keeps status 410) checked before routing, and an optional `markdownNegotiation` flag that rewrites an extension-less path to its `.md` twin when `Accept` contains `text/markdown`. Teach `StaticSite` to take extra response headers (the blog needs `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, HSTS with `includeSubDomains`, and a CSP header of only `frame-ancestors 'none'`, because the full policy is a per-page meta element). Export the edge-function code path so the blog can unit-test its own redirect table against it. Tag a release.

Milestone 2 adds `infra/` to the blog with a CDK app: one certificate stack and one site stack using `StaticSite` with `routing: 'file'`, the redirect table ported from `netlify.toml`, and no server routes yet. A GitHub Actions workflow builds and uploads `dist/` with the cache rules from `netlify.toml` (`/_astro/*` immutable, `/media/*` a week, everything else revalidate, `.md` files with content type `text/markdown`). The site is checked on its `*.cloudfront.net` address. Netlify still serves the real domain.

Milestone 3 swaps storage. Add `@aws-sdk/client-s3` and `@aws-sdk/client-dynamodb` (ask first). Write S3 and DynamoDB implementations of the existing store interfaces, chosen at runtime by an environment variable, so the Netlify build keeps working during the migration. Unit-test them against fakes the same way `tests/` already fakes the Blobs store.

Milestone 4 moves the request-time routes. Bump Astro to 7.5 or later, switch the adapter to `@astrojs/node` in `middleware` mode, and package `dist/server/` as a Lambda function with the Lambda Web Adapter layer, Node 22, arm64, 512 MB, 10-second timeout. Add CloudFront behaviours for `/api/*`, `/stats`, `/reading/sent` and `/contact/sent` pointing at the Function URL with caching disabled and the viewer's headers, query string and cookies forwarded. Read the client IP from `cloudfront-viewer-address` in `clientAddress`. Verify first that a browser POST through OAC reaches the function; if not, take the fallback in the Decision Log.

Milestone 5 ports `netlify/functions/session-insights.mts` to a Lambda handler triggered by an EventBridge Scheduler rule at 15:00 UTC, with a 5-minute timeout. Counter pruning is deleted because DynamoDB TTL now does it.

Milestone 6 replaces the Netlify build hook: a Sanity webhook calls GitHub's `repository_dispatch` with a fine-grained token limited to this repository's Actions; the deploy workflow listens for it, sleeps 300 seconds, builds and deploys, in a concurrency group that cancels queued runs.

Milestone 7 is the cutover from the `hosting-infra` runbook: lower the TTL a day before, point the apex and `www` CNAMEs at CloudFront in Cloudflare (grey cloud), verify, wait a day, then remove the domain from Netlify, delete the site, and remove `netlify.toml`, `netlify/`, `@astrojs/netlify`, `@netlify/*` and the Netlify notes in `AGENTS.md` and `ARCHITECTURE.md` in one commit.


## Concrete Steps

Every command that deploys, changes DNS, changes Cloudflare, Sanity webhooks or Netlify is Hamish's to run. Commands below are run from the repository root unless a directory is named.

Milestone 2 deploy, once Milestone 1 is tagged and the platform stack exists:

    cd infra
    pnpm install
    pnpm test
    npx cdk deploy --all

Copy the `BlogSite` outputs into GitHub as in the `hosting-infra` runbook (`AWS_DEPLOY_ROLE_ARN` secret, `AWS_SITE_BUCKET` and `AWS_DISTRIBUTION_ID` variables), then run the deploy workflow by hand.


## Validation and Acceptance

Against the `DistributionDomainName` output (`D=https://dxxxx.cloudfront.net`):

    curl -sI $D/work | head -1                                   # HTTP/2 200
    curl -sI $D/work.html | head -1                              # 200 (the file itself)
    curl -sI $D/projects | grep -iE '^HTTP|location'             # 301, location /work
    curl -sI $D/projects/otto | head -1                          # 410
    curl -sI $D/nope | head -1                                   # 404
    curl -s  $D/work -H 'Accept: text/markdown' | head -3        # markdown, not HTML
    curl -sI $D/_astro/<any file> | grep -i cache-control        # max-age=31536000, immutable

After Milestone 4, also: a page view on the CloudFront address produces a `/api/collect` request that answers 204 in the browser's network panel; `curl -sI $D/stats` answers 401 without the token; submitting the contact form lands on `/contact/sent` and sends the Resend email. After Milestone 5, invoke the insights function once by hand (`aws lambda invoke`) and see the report on `/stats`.

`pnpm run test` and `pnpm run build` must pass after every milestone. `tests/redirects.test.ts` should be pointed at the new redirect table in Milestone 2 so it keeps asserting every target exists in the build.


## Idempotence and Recovery

Every milestone before 7 is additive: Netlify keeps serving hamishburke.com until the DNS records change, so any AWS stack can be deleted and redeployed. The site bucket defaults to `RemovalPolicy.RETAIN`. Rollback after Milestone 7 is putting the Cloudflare records back, which works until the Netlify site is deleted, so that deletion waits a day. Netlify Blobs data (sessions, recommendations, reports) is not migrated; the analytics sample restarts from cutover. If Hamish wants the recommendations kept, export them from `/stats` before deleting the Netlify site.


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

`StaticSiteProps` gains `redirects`, `markdownNegotiation` and `extraHeaders?: Record<string, string>`, passed through to the above.

In the blog, new runtime dependencies (ask-first): `@astrojs/node`, `@aws-sdk/client-s3`, `@aws-sdk/client-dynamodb`, `@aws-sdk/client-ssm`. New dev dependencies under `infra/`: `aws-cdk`, `aws-cdk-lib`, `constructs`, `hosting-infra` pinned to a tag. Removed at Milestone 7: `@astrojs/netlify`, `@netlify/blobs`, `@netlify/functions`, `@netlify/edge-functions`.

Rough running cost at current traffic: inside the always-free allowances for CloudFront, Lambda and DynamoDB, a few cents of S3, nothing for Parameter Store or the Function URL. I haven't verified these against current AWS pricing.
