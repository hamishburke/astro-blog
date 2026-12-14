/**
 * The `.md` file the build writes beside a route, mirroring build.format
 * 'file'. The CloudFront edge function (markdownNegotiation in hosting-infra)
 * makes the same mapping when a request asks for text/markdown; Base.astro uses
 * this to advertise the twin.
 */
export function markdownTwin(pathname: string): string {
  const base = pathname === '/' ? '/index' : pathname.replace(/\/$/, '');
  return `${base}.md`;
}
