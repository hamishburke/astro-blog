/**
 * The editor's Lambda: wires `createEditor` to Parameter Store and the network.
 * Reached only through CloudFront at /edit, like the forms function (see
 * `../forms.ts` for why the Function URL checks `x-origin-verify`).
 */
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { SITE_URL } from '../../../src/site/config';
import font from '../../../src/assets/fonts/geist-latin-wght-normal.woff2';
import { hasOriginSecret, toRequest, type UrlEvent } from '../http';
import { createEditor } from './app';
import page from './page.html';

const ssm = new SSMClient({});

/**
 * Cached for five minutes, so a changed password takes hold without a deploy. A
 * missing parameter is not cached: it means setup is not finished yet.
 */
function parameter(name: string | undefined): () => Promise<string | undefined> {
  let value: string | undefined;
  let until = 0;
  return async () => {
    if (value && Date.now() < until) return value;
    try {
      const result = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
      value = result.Parameter?.Value?.trim();
      until = Date.now() + 300_000;
    } catch (error) {
      console.error(`Could not read ${name}`, error instanceof Error ? error.name : '');
      value = undefined;
    }
    return value;
  };
}

const editor = createEditor({
  page,
  font,
  origin: new URL(SITE_URL).origin,
  project: process.env.SANITY_PROJECT_ID ?? '',
  dataset: process.env.SANITY_DATASET ?? '',
  password: parameter(process.env.PASSWORD_PARAMETER),
  sanityToken: parameter(process.env.SANITY_TOKEN_PARAMETER),
  fetch,
  now: Date.now,
});

export async function handler(event: UrlEvent & { readonly cookies?: readonly string[] }) {
  // Function URLs move cookies out of the headers and into their own list.
  const headers = event.cookies?.length ? { ...event.headers, cookie: event.cookies.join('; ') } : event.headers;
  const request = toRequest({ ...event, headers });
  const response = hasOriginSecret(request, process.env.ORIGIN_VERIFY)
    ? await editor(request)
    : new Response('{"error":"unauthorised"}', { status: 401, headers: { 'content-type': 'application/json' } });

  const out: Record<string, string> = {};
  const cookies = response.headers.getSetCookie();
  response.headers.forEach((value, name) => {
    if (name !== 'set-cookie') out[name] = value;
  });
  return {
    statusCode: response.status,
    headers: out,
    cookies,
    body: Buffer.from(await response.arrayBuffer()).toString('base64'),
    isBase64Encoded: true,
  };
}
