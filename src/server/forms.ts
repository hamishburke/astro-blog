/**
 * The two form handlers, written against the Fetch API's Request and Response
 * so the same code runs as an Astro route on Netlify and inside the AWS forms
 * Lambda (`infra/functions/forms.ts`).
 *
 * Each submission becomes one email to Hamish and nothing else: there is no
 * store and no rate limiter. Abuse is bounded where the code runs (reserved
 * concurrency on the Lambda) and by the honeypot field on the contact form.
 */
import { cleanContactEmail } from './contact';
import { sendNotification } from './email';
import { MAX_RECOMMENDATION_LENGTH, cleanRecommendation } from './recommendations';
import { isNativeForm, submissionBody, submissionJson, submissionRedirect } from './submission';

/** Where a native (no script) form post lands, by outcome. */
export const FORM_PAGES = {
  contact: { ok: '/contact/sent', failed: '/contact/failed' },
  recommend: { ok: '/reading/sent', failed: '/reading/failed' },
} as const;

export async function handleContact(request: Request): Promise<Response> {
  const form = isNativeForm(request);
  const result = (status: number, error?: string): Response => form
    ? submissionRedirect(status === 200 ? FORM_PAGES.contact.ok : FORM_PAGES.contact.failed)
    : submissionJson(status, error ? { error } : { ok: true });
  const body = await submissionBody(request);
  if (body instanceof Response) return form ? result(body.status, 'bad_body') : body;
  const email = cleanContactEmail(body.email);
  if (!email) return result(400, 'invalid_email');
  // A hidden field catches basic bots without collecting more visitor data.
  if (body.website) return result(200);

  try {
    await sendNotification('Someone would like to hear from you', `Please get in touch with ${email}.\n\nSent from the contact banner on hamishburke.com.`, email);
    return result(200);
  } catch {
    console.error('Contact notification failed');
    return result(503, 'unavailable');
  }
}

export async function handleRecommend(request: Request): Promise<Response> {
  const form = isNativeForm(request);
  const result = (status: number, error?: string): Response => form
    ? submissionRedirect(status === 200 ? FORM_PAGES.recommend.ok : FORM_PAGES.recommend.failed)
    : submissionJson(status, error ? { error, ...(error === 'invalid_title' ? { maxLength: MAX_RECOMMENDATION_LENGTH } : {}) } : { ok: true });
  const body = await submissionBody(request);
  if (body instanceof Response) return form ? result(body.status, 'bad_body') : body;
  const title = cleanRecommendation(body.title);
  if (!title) return result(400, 'invalid_title');

  try {
    await sendNotification('A book recommendation for you', `Someone recommended:\n\n${title}\n\nSent from the reading page on hamishburke.com.`);
    return result(200);
  } catch {
    console.error('Book recommendation notification failed');
    return result(503, 'unavailable');
  }
}
