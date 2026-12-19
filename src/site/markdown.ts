/**
 * The markdown twin `scripts/build-markdown.ts` writes for a route, under
 * `build.format: 'file'`. `Base.astro` advertises it in a link element; the
 * CloudFront edge function (`markdownNegotiation` in `infra/lib/blog-stack.ts`)
 * serves the same file when a request asks for `text/markdown`.
 */
export function markdownTwin(pathname: string): string {
  const base = pathname === '/' ? '/index' : pathname.replace(/\/$/, '');
  return `${base}.md`;
}
