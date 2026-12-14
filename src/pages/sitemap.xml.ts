import type { APIRoute } from 'astro';
import { getPosts, getReports, getWorkStories } from '../content/queries';
import { feedTags, getFeed } from '../content/feed';
import { tagSlug } from '../content/writing';
import { escapeXml } from '../site/escape';
import { absoluteUrl } from '../site/config';

/**
 * Every public page once. The form outcome pages are never listed, and the
 * static pages carry no `lastmod`: a build timestamp would tell a crawler the
 * page changed every deploy, which is worse than saying nothing.
 */
const STATIC_PATHS = [
  '/',
  '/work',
  '/reading',
  '/about',
  '/cv',
  '/contact',
  '/privacy',
];

function entry(path: string, lastmod?: string): string {
  const modified = lastmod ? `<lastmod>${escapeXml(lastmod.slice(0, 10))}</lastmod>` : '';
  return `  <url><loc>${escapeXml(absoluteUrl(path))}</loc>${modified}</url>`;
}

export const GET: APIRoute = async () => {
  const [stories, posts, reports, feed] = await Promise.all([
    getWorkStories(),
    getPosts(),
    getReports(),
    getFeed(),
  ]);

  const urls = [
    ...STATIC_PATHS.map((path) => entry(path)),
    ...stories.map((story) => entry(`/work/${story.slug}`, story.updatedAt ?? story.date)),
    ...posts.map((post) => entry(`/posts/${post.slug}`, post.updatedAt ?? post.publishedAt)),
    ...reports.map((report) => entry(`/reports/${report.slug}`, report.updatedAt ?? report.publishedAt)),
    ...feedTags(feed).map((tag) => entry(`/tags/${tagSlug(tag)}`)),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;

  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
};
