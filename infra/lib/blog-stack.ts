import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import { StaticSite } from 'hosting-infra';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REDIRECTS } from '../redirects.ts';
import { CSP_HEADER, EXTRA_HEADERS, GITHUB_REPO, PARAMETERS, PERMISSIONS_POLICY, SANITY, SITE } from './config.ts';

const infraRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface BlogStackProps extends StackProps {
  /** From BlogCertificate in us-east-1. Omit to serve only on the cloudfront.net address. */
  readonly certificate?: acm.ICertificate;
  /**
   * Most concurrent copies of the forms function. Caps what a flood of
   * submissions can cost. 0 leaves it unreserved, for an account whose total
   * concurrency is still the new-account limit of 10 (Lambda refuses to
   * reserve any of those).
   */
  readonly formsConcurrency?: number;
}

/**
 * hamishburke.com: the prerendered site in S3 behind CloudFront, through
 * StaticSite, plus one Lambda for the two forms at /api/*.
 */
export class BlogStack extends Stack {
  constructor(scope: Construct, id: string, props: BlogStackProps) {
    super(scope, id, props);

    const site = new StaticSite(this, 'Site', {
      siteName: SITE.name,
      routing: 'file',
      redirects: REDIRECTS,
      markdownNegotiation: true,
      domain: props.certificate ? { names: [...SITE.domains], certificate: props.certificate } : undefined,
      github: SITE.github,
      tags: SITE.tags,
      contentSecurityPolicy: CSP_HEADER,
      permissionsPolicy: PERMISSIONS_POLICY,
      extraHeaders: EXTRA_HEADERS,
      hstsIncludeSubdomains: true,
    });

    const originVerify = ssm.StringParameter.valueForStringParameter(this, PARAMETERS.originVerify);
    const resendKey = ssm.StringParameter.fromSecureStringParameterAttributes(this, 'ResendKey', {
      parameterName: PARAMETERS.resendApiKey,
    });

    const concurrency = props.formsConcurrency ?? 2;
    const forms = new NodejsFunction(this, 'Forms', {
      description: 'hamishburke.com contact and book recommendation forms',
      entry: join(infraRoot, 'functions/forms.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      ...(concurrency > 0 ? { reservedConcurrentExecutions: concurrency } : {}),
      // The handlers import from src/, outside this package, so esbuild needs
      // the repository root to resolve them.
      projectRoot: join(infraRoot, '..'),
      depsLockFilePath: join(infraRoot, 'package-lock.json'),
      bundling: {
        format: OutputFormat.ESM,
        target: 'node22',
        minify: true,
        sourceMap: true,
        // The Node 22 runtime ships the v3 SDK.
        externalModules: ['@aws-sdk/*'],
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
      environment: {
        NODE_OPTIONS: '--enable-source-maps',
        RESEND_KEY_PARAMETER: PARAMETERS.resendApiKey,
        NOTIFICATION_FROM: ssm.StringParameter.valueForStringParameter(this, PARAMETERS.notificationFrom),
        ORIGIN_VERIFY: originVerify,
      },
      logGroup: new logs.LogGroup(this, 'FormsLogs', { retention: logs.RetentionDays.ONE_MONTH }),
    });
    // The parameter is encrypted with the AWS managed aws/ssm key, whose key
    // policy already lets this account's principals decrypt through SSM, so
    // read access to the parameter is all the function needs.
    resendKey.grantRead(forms);

    // AuthType NONE: Origin Access Control cannot sign a browser's form POST,
    // so the function checks CloudFront's x-origin-verify header instead.
    const url = forms.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });

    site.distribution.addBehavior(
      '/api/*',
      new origins.FunctionUrlOrigin(url, {
        customHeaders: { 'x-origin-verify': originVerify },
        readTimeout: Duration.seconds(15),
      }),
      {
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        // Everything the browser sent except Host, which must be the
        // function URL's own host for Lambda to route the request.
        originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        compress: true,
      },
    );

    // The phone editor. Its own function, so the public forms never hold a
    // credential that can write to Sanity.
    const editor = new NodejsFunction(this, 'Editor', {
      description: 'hamishburke.com/edit, the reading list editor',
      entry: join(infraRoot, 'functions/editor/lambda.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(45),
      ...(concurrency > 0 ? { reservedConcurrentExecutions: 5 } : {}),
      projectRoot: join(infraRoot, '..'),
      depsLockFilePath: join(infraRoot, 'package-lock.json'),
      bundling: {
        format: OutputFormat.ESM,
        target: 'node22',
        minify: true,
        loader: { '.html': 'text', '.woff2': 'binary' },
        externalModules: ['@aws-sdk/*'],
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
      environment: {
        PASSWORD_PARAMETER: PARAMETERS.editorPassword,
        SANITY_TOKEN_PARAMETER: PARAMETERS.sanityToken,
        GITHUB_TOKEN_PARAMETER: PARAMETERS.githubToken,
        SETUP_CODE_PARAMETER: PARAMETERS.setupCode,
        GITHUB_REPO,
        SANITY_PROJECT_ID: SANITY.projectId,
        SANITY_DATASET: SANITY.dataset,
        ORIGIN_VERIFY: originVerify,
      },
      logGroup: new logs.LogGroup(this, 'EditorLogs', { retention: logs.RetentionDays.ONE_MONTH }),
    });
    // Its settings page saves the password and tokens, so it can also write
    // them, and delete the one-time setup code once used. Nothing else.
    const parameter = (name: string) =>
      this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: name.slice(1) });
    const own = [PARAMETERS.editorPassword, PARAMETERS.sanityToken, PARAMETERS.githubToken].map(parameter);
    editor.addToRolePolicy(new iam.PolicyStatement({ actions: ['ssm:GetParameter'], resources: [...own, parameter(PARAMETERS.setupCode)] }));
    editor.addToRolePolicy(new iam.PolicyStatement({ actions: ['ssm:PutParameter'], resources: own }));
    editor.addToRolePolicy(new iam.PolicyStatement({ actions: ['ssm:DeleteParameter'], resources: [parameter(PARAMETERS.setupCode)] }));
    const editorOrigin = new origins.FunctionUrlOrigin(editor.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE }), {
      customHeaders: { 'x-origin-verify': originVerify },
      readTimeout: Duration.seconds(45),
    });
    for (const path of ['/edit', '/edit/*']) {
      site.distribution.addBehavior(path, editorOrigin, {
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        compress: true,
      });
    }

    new CfnOutput(this, 'FormsFunctionUrl', {
      value: url.url,
      description: 'Should answer 401 when called directly, without CloudFront.',
    });
  }
}
