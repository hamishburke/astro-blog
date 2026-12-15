/** Names both stacks, the runbook and the deploy workflow agree on. */
export const SITE = {
  name: 'hamishburke',
  domains: ['hamishburke.com', 'www.hamishburke.com'],
  // GitHub's OIDC subject carries the permanent owner and repository ids, and the
  // deploy role trusts that exact string. Read it back with:
  //   gh api repos/hamishburke/astro-blog/actions/oidc/customization/sub
  github: { owner: 'hamishburke@21288505', repo: 'astro-blog@1030017861' },
  tags: { client: 'Hamish', project: 'hamishburke' },
} as const;

/** Public identifiers, the same ones the deploy workflow builds with. */
export const SANITY = { projectId: 'qnuj1c4o', dataset: 'production' } as const;

/** The repository whose Deploy to AWS workflow the editor starts. */
export const GITHUB_REPO = 'hamishburke/astro-blog';

/**
 * Parameter Store names. Create them by hand before the first deploy (see the
 * runbook); nothing secret lives in this repository or in a template.
 */
export const PARAMETERS = {
  /** SecureString. Read by the forms function at cold start. */
  resendApiKey: '/hamishburke/resend-api-key',
  /** String, e.g. "Website <notifications@hamishburke.dev>", the domain verified in Resend. */
  notificationFrom: '/hamishburke/notification-from',
  /**
   * String. A long random value CloudFront sends to the forms function so the
   * Function URL refuses requests that skip CloudFront. A String rather than a
   * SecureString because CloudFront custom headers cannot read SecureStrings.
   * It is a gate against bypassing the CDN, not a credential.
   */
  originVerify: '/hamishburke/origin-verify',
  /** SecureString, 20 characters or more. The password for the editor at /edit. */
  editorPassword: '/hamishburke/editor-password',
  /** SecureString. A Sanity token with the Editor role, used only by the editor. */
  sanityToken: '/hamishburke/sanity-editor-token',
  /** SecureString. A GitHub token with Actions: read and write on astro-blog. */
  githubToken: '/hamishburke/github-deploy-token',
  /** SecureString, `<expiry ms>:<digits>`. One-time code for choosing the editor password. */
  setupCode: '/hamishburke/editor-setup-code',
} as const;

/**
 * The full Content-Security-Policy is a per-page meta element written by
 * Astro, with a hash for the one inline script. A header that also named
 * script-src would be enforced alongside it and block that script, so the
 * header carries only the directive a meta element cannot express.
 */
export const CSP_HEADER = "frame-ancestors 'none'";

/** Headers netlify.toml set on every response, beyond what StaticSite sets. */
export const EXTRA_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const;

export const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()';
