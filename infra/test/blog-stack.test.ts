import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import { BlogStack, type BlogStackProps } from '../lib/blog-stack.ts';
import { PARAMETERS } from '../lib/config.ts';

// Synthetic values only: no AWS lookups, credentials or deployment. Bundling
// is skipped so the tests do not run esbuild.
const ACCOUNT = '123456789012';
const CERT = `arn:aws:acm:us-east-1:${ACCOUNT}:certificate/00000000-0000-0000-0000-000000000000`;

function template(props: Partial<BlogStackProps> = {}): Template {
  const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
  const stack = new BlogStack(app, 'BlogSite', {
    env: { account: ACCOUNT, region: 'ap-southeast-2' },
    ...props,
  });
  return Template.fromStack(stack);
}

function withCert(): Template {
  const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
  const stack = new BlogStack(app, 'BlogSite', { env: { account: ACCOUNT, region: 'ap-southeast-2' } });
  return Template.fromStack(
    new BlogStack(app, 'BlogSiteWithCert', {
      env: { account: ACCOUNT, region: 'ap-southeast-2' },
      certificate: acm.Certificate.fromCertificateArn(stack, 'Cert', CERT),
    }),
  );
}

test('serves hamishburke.com and www, which redirects to the apex', () => {
  withCert().hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({ Aliases: ['hamishburke.com', 'www.hamishburke.com'] }),
  });
});

test('the edge function routes .html files, negotiates markdown and carries the legacy redirects', () => {
  const t = template();
  t.hasResourceProperties('AWS::CloudFront::Function', {
    FunctionCode: Match.stringLikeRegexp('"routing":"file"'),
  });
  t.hasResourceProperties('AWS::CloudFront::Function', {
    FunctionCode: Match.stringLikeRegexp('"markdown":true'),
  });
  t.hasResourceProperties('AWS::CloudFront::Function', {
    FunctionCode: Match.stringLikeRegexp('"/projects":\\{"to":"/work","status":301\\}'),
  });
});

test('/api/* goes to the forms function URL, uncached, with the origin secret header', () => {
  const t = template();
  t.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      CacheBehaviors: Match.arrayWith([
        Match.objectLike({
          PathPattern: '/api/*',
          AllowedMethods: Match.arrayWith(['POST']),
          CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad', // Managed-CachingDisabled
          ViewerProtocolPolicy: 'https-only',
        }),
      ]),
      Origins: Match.arrayWith([
        Match.objectLike({
          OriginCustomHeaders: [Match.objectLike({ HeaderName: 'x-origin-verify' })],
        }),
      ]),
    }),
  });
  t.hasResourceProperties('AWS::Lambda::Url', { AuthType: 'NONE' });
});

test('the forms function is capped, ARM, Node 22, and reads only its own parameter', () => {
  const t = template();
  t.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs22.x',
    Architectures: ['arm64'],
    ReservedConcurrentExecutions: 2,
    Environment: { Variables: Match.objectLike({ RESEND_KEY_PARAMETER: PARAMETERS.resendApiKey }) },
  });
  t.hasResourceProperties('AWS::IAM::Policy', {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Action: Match.arrayWith(['ssm:GetParameter']),
          Resource: Match.objectLike({ 'Fn::Join': Match.arrayWith([Match.arrayWith([Match.stringLikeRegexp('parameter/hamishburke/resend-api-key')])]) }),
        }),
      ]),
    },
  });
});

test('/edit and /edit/* go to the editor, uncached', () => {
  const t = template();
  for (const path of ['/edit', '/edit/*']) {
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({
            PathPattern: path,
            AllowedMethods: Match.arrayWith(['POST']),
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad', // Managed-CachingDisabled
            ViewerProtocolPolicy: 'redirect-to-https',
          }),
        ]),
      }),
    });
  }
});

test('only the editor can read the Sanity token, and it cannot read the Resend key', () => {
  const t = template();
  t.hasResourceProperties('AWS::Lambda::Function', {
    ReservedConcurrentExecutions: 5,
    Environment: {
      Variables: Match.objectLike({
        PASSWORD_PARAMETER: PARAMETERS.editorPassword,
        SANITY_TOKEN_PARAMETER: PARAMETERS.sanityToken,
      }),
    },
  });
  const policies = Object.entries(t.findResources('AWS::IAM::Policy'));
  const holders = (name: string) =>
    policies.filter(([, policy]) => JSON.stringify(policy).includes(`parameter${name}`)).map(([id]) => id);
  const [editor, ...others] = holders(PARAMETERS.sanityToken);
  assert.match(editor ?? '', /^Editor/);
  assert.deepEqual(others, []);
  assert.deepEqual(holders(PARAMETERS.editorPassword), [editor]);
  assert.deepEqual(holders(PARAMETERS.githubToken), [editor]);
  assert.deepEqual(holders(PARAMETERS.setupCode), [editor]);
  assert.equal(holders(PARAMETERS.resendApiKey).length, 1);
  assert.notEqual(holders(PARAMETERS.resendApiKey)[0], editor);
});

test('formsConcurrency 0 leaves the function unreserved for a new account', () => {
  const t = template({ formsConcurrency: 0 });
  t.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs22.x',
    ReservedConcurrentExecutions: Match.absent(),
  });
});

test('response headers include the CSP and cross-origin policies', () => {
  template().hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
    ResponseHeadersPolicyConfig: Match.objectLike({
      SecurityHeadersConfig: Match.objectLike({
        ContentSecurityPolicy: { ContentSecurityPolicy: "frame-ancestors 'none'", Override: true },
        StrictTransportSecurity: Match.objectLike({ IncludeSubdomains: true }),
      }),
      CustomHeadersConfig: {
        Items: Match.arrayWith([
          Match.objectLike({ Header: 'Cross-Origin-Opener-Policy', Value: 'same-origin' }),
          Match.objectLike({ Header: 'Cross-Origin-Resource-Policy', Value: 'same-origin' }),
        ]),
      },
    }),
  });
});
