# infra

CDK app that hosts hamishburke.com on AWS (ap-southeast-2) through
[`hosting-infra`](https://github.com/hamishburke/hosting-infra).

| Stack | Region | What it is |
| --- | --- | --- |
| `BlogCertificate` | us-east-1 | TLS certificate for `hamishburke.com` and `www`, validated by CNAME in Cloudflare |
| `BlogSite` | ap-southeast-2 | `StaticSite` (private S3 bucket, CloudFront, edge function with the legacy redirects and markdown negotiation, GitHub deploy role) plus the forms Lambda at `/api/*` and the reading list editor at `/edit` |

The site itself is uploaded by `.github/workflows/deploy-aws.yml`, not by CDK.
CDK only creates the infrastructure, so you run it from your laptop when the
infrastructure changes, not on every content change.

This package is deliberately outside the pnpm workspace and uses npm, because
`hosting-infra` is a private GitHub dependency that CI cannot install.

```bash
cd infra
npm install
npm test          # CDK assertion tests, no AWS access needed
npm run typecheck
```

## First deploy (run in this order)

Every command here changes your AWS account, DNS, GitHub or Sanity. Run them
from your laptop with the AWS CLI signed in to the account ending 2486.

### 0. Check

```bash
aws sts get-caller-identity                     # account ending 2486
node --version                                  # 22.x
```

Clear the past-due balance from the 4 November notice first if it is still
open: AWS can suspend an account with an unpaid bill.

### 1. Merge the hosting-infra PR with a merge commit

This package pins `hosting-infra` to commit `9dc021b`. Merge that PR with
**Create a merge commit** (not squash or rebase) so the commit stays on `main`,
then tag it:

```bash
cd ../hosting-infra && git fetch && git tag v0.2.0 9dc021b6dd4ab4f3907a22f7dfe4a1aaf06ce6cd && git push origin v0.2.0
```

### 2. Bootstrap CDK and deploy the platform stack (skip what is already done)

From `hosting-infra` (its RUNBOOK.md has the reasoning):

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
npx cdk bootstrap aws://$ACCOUNT/ap-southeast-2 aws://$ACCOUNT/us-east-1
aws iam list-open-id-connect-providers           # look for token.actions.githubusercontent.com
npm ci && npm test
npx cdk deploy Platform -c budgetEmail=<your email>
#   add -c createGithubOidcProvider=true only if the list above was empty
```

### 3. Check Lambda's concurrency limit

```bash
aws lambda get-account-settings --region ap-southeast-2 \
  --query AccountLimit.ConcurrentExecutions
```

If that prints `1000`, carry on. If it prints `10` (a newer account), Lambda will
not let a function reserve any of it, so add `-c formsConcurrency=0` to every
`cdk deploy` below. The forms then run without a cap, which is fine at this
traffic; you can ask AWS Support to raise the limit and drop the flag later.

### 4. Create the three parameters

Copy `RESEND_API_KEY` and `NOTIFICATION_FROM` from Netlify (Site configuration,
Environment variables). Nothing secret goes in the repository.

```bash
aws ssm put-parameter --region ap-southeast-2 --name /hamishburke/resend-api-key \
  --type SecureString --value '<RESEND_API_KEY>'
aws ssm put-parameter --region ap-southeast-2 --name /hamishburke/notification-from \
  --type String --value '<NOTIFICATION_FROM, e.g. Website <notifications@hamishburke.dev>>'
aws ssm put-parameter --region ap-southeast-2 --name /hamishburke/origin-verify \
  --type String --value "$(openssl rand -hex 32)"
```

The sender must be on `hamishburke.dev`, the domain with Resend's DNS records;
with a `hamishburke.com` sender the forms answer 503. After changing it, run
`npx cdk deploy BlogSite`, because the function gets the value at deploy time.

The last one is the header CloudFront sends to the forms function so its URL
refuses requests that skip CloudFront.

### 5. Deploy the stacks

```bash
cd astro-blog/infra
npm install
npm test
npx cdk deploy --all            # add -c formsConcurrency=0 if step 3 said 10
```

If `npm install` stops with `EINTEGRITY` on `hosting-infra` (npm builds a git
dependency on install, and a different build can hash differently), run
`npm install hosting-infra@github:hamishburke/hosting-infra#9dc021b6dd4ab4f3907a22f7dfe4a1aaf06ce6cd`
and commit the updated `package-lock.json`.

`BlogCertificate` waits at `CREATE_IN_PROGRESS` until the domain is proved.
Get the two validation records:

```bash
ARN=$(aws acm list-certificates --region us-east-1 \
  --query "CertificateSummaryList[?DomainName=='hamishburke.com'].CertificateArn" --output text)
aws acm describe-certificate --region us-east-1 --certificate-arn "$ARN" \
  --query "Certificate.DomainValidationOptions[].ResourceRecord"
```

Add each as a **CNAME** in Cloudflare (DNS for hamishburke.com), proxy status
**DNS only**, and leave them there for good (ACM renews with them). This does
not touch the live site. The deploy carries on within a few minutes.

### 6. Give GitHub the deploy role

From the `BlogSite` outputs:

```bash
gh secret set AWS_DEPLOY_ROLE_ARN --repo hamishburke/astro-blog --body "<DeployRoleArn>"
gh variable set AWS_SITE_BUCKET --repo hamishburke/astro-blog --body "<BucketName>"
gh variable set AWS_DISTRIBUTION_ID --repo hamishburke/astro-blog --body "<DistributionId>"
```

### 7. Merge the astro-blog PR

The push to `main` deploys to Netlify as before (now without analytics) and runs
**Deploy to AWS**, which builds and uploads to the bucket. If the workflow ran
before step 6, run it again:

```bash
gh workflow run deploy-aws.yml --repo hamishburke/astro-blog
```

In Cal.com, delete the webhook that pointed at `/api/cal-webhook`: the route is
gone.

### 8. Check it on the CloudFront address

```bash
D=https://<DistributionDomainName>
curl -sI $D/work | head -1                                   # 200
curl -sI $D/projects | grep -iE '^HTTP|location'             # 301, location: /work
curl -sI $D/projects/otto | head -1                          # 410
curl -sI $D/nope | head -1                                   # 404
curl -s  $D/work -H 'Accept: text/markdown' | head -3        # markdown, not HTML
curl -sI $D/_astro/$(aws s3 ls s3://<BucketName>/_astro/ | awk 'NR==1{print $4}') | grep -i cache-control
                                                             # max-age=31536000, immutable
curl -s -o /dev/null -w '%{http_code}\n' -X POST <FormsFunctionUrl>api/contact
                                                             # 401: the URL refuses callers that skip CloudFront
curl -s -X POST $D/api/recommend -H 'content-type: application/json' \
  -H 'origin: https://hamishburke.com' -d '{"title":"Test from the AWS deploy"}'
                                                             # {"ok":true} and an email arrives
```

The forms only accept the `hamishburke.com` origin (or their own), so test them
with curl now and in a browser after the DNS switch.

### 9. Point Sanity publishes at GitHub

Create a fine-grained GitHub token: repository `hamishburke/astro-blog` only,
permission **Contents: Read and write** (the dispatch endpoint needs it). Then in
Sanity (manage.sanity.io, project qnuj1c4o, API, Webhooks) add a webhook:

- URL `https://api.github.com/repos/hamishburke/astro-blog/dispatches`, method POST
- Dataset `production`, trigger on create, update and delete, drafts off
- Projection `{"event_type": "sanity-publish"}`
- Headers `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`

Publish a small change in Studio and watch **Deploy to AWS** run. Keep the Netlify build hook webhook until step 11.

### 10. DNS cutover (Cloudflare)

Change the records that point at Netlify:

| Name | Type | Target | Proxy |
| --- | --- | --- | --- |
| `hamishburke.com` | CNAME | `<DistributionDomainName>` | DNS only |
| `www` | CNAME | `<DistributionDomainName>` | DNS only |

```bash
curl -sI https://hamishburke.com | grep -iE '^HTTP|x-cache'      # x-cache: ... from cloudfront
curl -sI https://www.hamishburke.com | grep -iE '^HTTP|location' # 301 to https://hamishburke.com/
```

Then submit both forms in a browser, with JavaScript on and off.

### 11. Switch off Netlify (a day later; done 17/12/2026)

Putting the two DNS records back is the rollback until you do this. In Netlify,
remove the custom domain, then delete the site. In Sanity, delete the webhook
that calls Netlify's build hook. Then merge the Netlify clean-up PR.

## The reading list editor

`https://hamishburke.com/edit` is a phone page for the books, projects and About
page, run by its own
Lambda (`functions/editor/`). Everything it needs is set from the page itself,
so no secret passes through a terminal or a chat:

1. Make a one-time setup code, good for a day, and open the page:

   ```bash
   CODE=$(LC_ALL=C tr -dc 0-9 </dev/urandom | head -c 12)
   aws ssm put-parameter --region ap-southeast-2 --name /hamishburke/editor-setup-code \
     --type SecureString --overwrite --value "$(( $(date +%s) + 86400 ))000:$CODE" && echo "$CODE"
   ```

   Enter the code and choose a password (let the phone suggest one). The code
   is deleted once used. Run this again to change a forgotten password; that
   also signs every phone out, because sessions are signed with the password.
2. The page then asks for a Sanity token: in Sanity (project qnuj1c4o, API,
   Tokens) add one called `phone editor` with the **Editor** role. The page
   checks it with a dry-run write before saving it.
3. Settings asks for a GitHub token, so each publish starts **Deploy to AWS**:
   a fine-grained token for `astro-blog` only, with **Actions: Read and write**
   (it cannot push code). Connecting starts one deploy as the check.

The page saves each one to Parameter Store (`/hamishburke/editor-password`,
`/hamishburke/sanity-editor-token`, `/hamishburke/github-deploy-token`).
Settings also has **Update site now**, for changes made in Studio, until the
Sanity webhook in step 9 exists.

## Later deploys

Content: nothing to do, Sanity publishes deploy themselves. Code: merge to
`main`. Infrastructure (this folder): `npx cdk diff` then `npx cdk deploy --all`.
