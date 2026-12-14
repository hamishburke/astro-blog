/**
 * Legacy URL policy for the AWS distribution: exact paths that 301 or answer
 * 410 at the edge, baked into the CloudFront Function by `StaticSite`.
 *
 * Until Netlify is switched off, `netlify.toml` carries the same rules for the
 * Netlify deploy, and `tests/redirects.test.ts` fails if the two disagree. The
 * host rules (http to https, www to the apex) are not here: CloudFront redirects
 * http itself, and `StaticSite` redirects every alias to the first domain name.
 */
export interface LegacyRedirect {
  readonly to?: string;
  readonly status: 301 | 410;
}

export const REDIRECTS: Readonly<Record<string, LegacyRedirect>> = {
  '/writing': { to: '/work?type=writing', status: 301 },
  '/writing.html': { to: '/work?type=writing', status: 301 },
  '/writing.md': { to: '/work.md', status: 301 },
  '/projects': { to: '/work', status: 301 },
  '/terms': { to: '/', status: 301 },
  '/notes/one-view-of-the-answer': { to: '/posts/one-view-of-the-answer', status: 301 },
  '/tools': { to: '/work', status: 301 },
  '/now': { to: '/about', status: 301 },
  '/projects/sprint-coach': { to: '/work/sprint-coach', status: 301 },
  '/projects/brontehf': { to: '/work/brontehf', status: 301 },
  '/projects/you-inc': { to: '/work/you-inc', status: 301 },
  '/projects/gpu-share': { to: '/work/gpu-share', status: 301 },
  '/projects/health-agent': { to: '/work/health-agent', status: 301 },
  '/posts/gpu-share': { to: '/posts/building-a-private-ai-server-for-friends', status: 301 },
  '/tags/update': { to: '/work?type=writing', status: 301 },
  '/tags/research': { to: '/work?type=writing', status: 301 },
  '/tags/web-app': { to: '/work?type=writing', status: 301 },
  '/tags/ollama': { to: '/tags/ai', status: 301 },
  '/tags/cloudflare': { to: '/tags/self-hosted', status: 301 },
  '/tags/infrastructure': { to: '/tags/architecture', status: 301 },
  '/tags/devops': { to: '/tags/architecture', status: 301 },
  '/tags/health': { to: '/tags/data-pipelines', status: 301 },
  '/tags/data-engineering': { to: '/tags/data-pipelines', status: 301 },
  '/tags/bigdata': { to: '/tags/data-pipelines', status: 301 },
  '/tags/pyspark': { to: '/tags/data-pipelines', status: 301 },
  '/tags/hadoop': { to: '/tags/data-pipelines', status: 301 },
  '/projects/bedroom-layout-designer': { status: 410 },
  '/projects/drop-eta': { status: 410 },
  '/projects/otto': { status: 410 },
  '/projects/piano-improvisation-helper': { status: 410 },
  '/projects/wiki-router': { status: 410 },
  '/reports/a-survey-of-nosql-databases-and-polyglot-persistence-patterns': { status: 410 },
  '/api/pdf': { status: 410 },
  '/api/insights': { status: 410 },
};
