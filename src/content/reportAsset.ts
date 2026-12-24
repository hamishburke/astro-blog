/** Restrict build-time downloads to published Sanity file assets. */
export function reportAsset(url: string): string {
  const match = /^https:\/\/cdn\.sanity\.io\/files\/[a-z0-9]+\/[a-z0-9_-]+\/([a-f0-9]+)\.pdf$/.exec(url);
  if (!match) throw new Error('Expected a public Sanity PDF asset');
  return match[1]!;
}
