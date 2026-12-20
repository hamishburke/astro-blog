import { LOCALE } from '../site/config';
import type { Post, Report, WritingEntry } from './types';

const monthYear = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const formatMonthYear = (iso: string): string => monthYear.format(new Date(iso));
export const formatFullDate = (iso: string): string => fullDate.format(new Date(iso));

/** Compare instants: a date and a timestamp with an offset can sort backwards as text. */
export function newestFirst(a: { publishedAt: string }, b: { publishedAt: string }): number {
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
}

/** The tag's URL segment. Every tag link on the site is built with this. */
export function tagSlug(tag: string): string {
  return (
    tag
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'tag'
  );
}

/**
 * Posts and reports as one stream, newest first.
 *
 * The query layer is imported here rather than at the top of the file so the
 * pure exports above stay importable under `tsx`, which cannot resolve the
 * `astro:env/server` module the Sanity client needs.
 */
export async function getWriting(): Promise<WritingEntry[]> {
  const { getPosts, getReports } = await import('./queries');
  const [posts, reports] = await Promise.all([getPosts(), getReports()]);

  return mergeWriting(posts, reports);
}

/** Pure source-to-writing mapping; preserves unassessed scores and explicit zero. */
export function mergeWriting(posts: Post[], reports: Report[]): WritingEntry[] {
  const entries: WritingEntry[] = [
    ...posts.map((post) => ({
      type: 'post' as const,
      valueScore: post.valueScore,
      title: post.title,
      ...(post.coverImage && { coverImage: post.coverImage }),
      excerpt: post.excerpt,
      href: `/posts/${post.slug}`,
      publishedAt: post.publishedAt,
      displayDate: formatMonthYear(post.publishedAt),
      tags: post.tags ?? [],
    })),
    ...reports.map((report) => ({
      type: 'report' as const,
      valueScore: report.valueScore,
      title: report.title,
      excerpt: report.description,
      href: `/reports/${report.slug}`,
      publishedAt: report.publishedAt,
      displayDate: formatMonthYear(report.publishedAt),
      tags: report.tags ?? [],
    })),
  ];

  return entries.sort(newestFirst);
}
