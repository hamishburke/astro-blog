import { App } from 'aws-cdk-lib';
import { CloudFrontCertificateStack, HOME_REGION } from 'hosting-infra';
import { BlogStack } from '../lib/blog-stack.ts';
import { SITE } from '../lib/config.ts';

const app = new App();
const account = process.env.CDK_DEFAULT_ACCOUNT;

/*
 * `-c domain=false` deploys the site on its cloudfront.net address only, with
 * no certificate stack. Use it to test before DNS is ready; the default adds the
 * hamishburke.com certificate and domain names.
 */
const withDomain = app.node.tryGetContext('domain') !== 'false';
const formsConcurrency = Number(app.node.tryGetContext('formsConcurrency') ?? 2);

const cert = withDomain
  ? new CloudFrontCertificateStack(app, 'BlogCertificate', {
      env: { account, region: 'us-east-1' },
      crossRegionReferences: true,
      domainNames: [...SITE.domains],
    })
  : undefined;

new BlogStack(app, 'BlogSite', {
  env: { account, region: HOME_REGION },
  crossRegionReferences: true,
  certificate: cert?.certificate,
  formsConcurrency,
});
