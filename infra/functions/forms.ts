/**
 * The forms Lambda: POST /api/contact and POST /api/recommend, reached only
 * through the site's CloudFront distribution.
 *
 * The Function URL has auth type NONE, because CloudFront's Origin Access
 * Control cannot sign a browser's form POST (AWS requires a body hash header
 * that browsers never send). Instead CloudFront adds `x-origin-verify` with a
 * shared secret, and anything without it gets a 401, so the URL cannot be used
 * to skip CloudFront. Never answer 403 or 404 from here: the distribution
 * replaces both with the HTML 404 page.
 */
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { handleContact, handleRecommend } from '../../src/server/forms';
import { hasOriginSecret, toRequest, toResult, type UrlEvent, type UrlResult } from './http';

const ROUTES: Record<string, (request: Request) => Promise<Response>> = {
  '/api/contact': handleContact,
  '/api/recommend': handleRecommend,
};

const ssm = new SSMClient({});
let resendKey: Promise<void> | undefined;

/**
 * Reads the Resend key from Parameter Store once per cold start and puts it
 * where `src/server/secrets.ts` looks. A failed read is retried on the next
 * request rather than cached.
 */
function loadSecrets(): Promise<void> {
  resendKey ??= ssm
    .send(new GetParameterCommand({ Name: process.env.RESEND_KEY_PARAMETER, WithDecryption: true }))
    .then((result) => {
      process.env.RESEND_API_KEY = result.Parameter?.Value ?? '';
    })
    .catch((error: unknown) => {
      resendKey = undefined;
      throw error;
    });
  return resendKey;
}

const json = (statusCode: number, error: string): UrlResult => ({
  statusCode,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  body: JSON.stringify({ error }),
});

export async function handler(event: UrlEvent): Promise<UrlResult> {
  const request = toRequest(event);
  if (!hasOriginSecret(request, process.env.ORIGIN_VERIFY)) return json(401, 'unauthorised');

  const route = ROUTES[event.rawPath];
  if (!route) return json(400, 'unknown_route');
  if (request.method !== 'POST') return json(405, 'method_not_allowed');

  try {
    await loadSecrets();
  } catch {
    // The handlers turn a missing key into their own 503 or failure redirect.
    console.error('Could not read the Resend key from Parameter Store');
  }
  return toResult(await route(request));
}
