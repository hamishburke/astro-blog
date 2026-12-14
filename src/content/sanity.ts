import { createClient } from '@sanity/client';
import { SANITY_API_VERSION, SANITY_DATASET, SANITY_PROJECT_ID } from 'astro:env/server';

/**
 * Every read goes to Sanity's live API, not its edge CDN. The CDN takes minutes
 * to purge, query by query and region by region, so a build started by a publish
 * would bake stale copy. Queries run only at build time, a handful per build.
 */
const sanity = createClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  useCdn: false,
});
export const fetchSanity = <T>(query: string, params: Record<string, unknown> = {}) =>
  sanity.fetch<T>(query, params);
