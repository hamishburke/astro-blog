/**
 * The editor's Lambda: wires `createEditor` to Parameter Store and the network.
 * Reached only through CloudFront at /edit, like the forms function (see
 * `../forms.ts` for why the Function URL checks `x-origin-verify`).
 */
import { DeleteParameterCommand, GetParameterCommand, PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { SITE_URL } from '../../../src/site/config';
import font from '../../../src/assets/fonts/geist-latin-wght-normal.woff2';
import { hasOriginSecret, toRequest, type UrlEvent } from '../http';
import { createEditor, type SecretName } from './app';
import page from './page.html';

const ssm = new SSMClient({});

const NAMES: Record<SecretName, string | undefined> = {
  password: process.env.PASSWORD_PARAMETER,
  sanity: process.env.SANITY_TOKEN_PARAMETER,
  github: process.env.GITHUB_TOKEN_PARAMETER,
  setup: process.env.SETUP_CODE_PARAMETER,
};

/**
 * Cached for five minutes, so a change made from another warm instance takes
 * hold soon. A missing parameter is not cached: it means setup is not finished.
 */
const cache = new Map<SecretName, { value: string; until: number }>();

async function secret(name: SecretName): Promise<string | undefined> {
  const hit = cache.get(name);
  if (hit && Date.now() < hit.until) return hit.value;
  cache.delete(name);
  try {
    const result = await ssm.send(new GetParameterCommand({ Name: NAMES[name], WithDecryption: true }));
    const value = result.Parameter?.Value?.trim();
    if (value) cache.set(name, { value, until: Date.now() + 300_000 });
    return value;
  } catch (error) {
    if (!(error instanceof Error && error.name === 'ParameterNotFound')) console.error(`Could not read ${NAMES[name]}`, error instanceof Error ? error.name : '');
    return undefined;
  }
}

async function store(name: SecretName, value: string | undefined): Promise<void> {
  cache.delete(name);
  if (value === undefined) {
    await ssm.send(new DeleteParameterCommand({ Name: NAMES[name] })).catch((error: unknown) => {
      if (!(error instanceof Error && error.name === 'ParameterNotFound')) throw error;
    });
    return;
  }
  await ssm.send(new PutParameterCommand({ Name: NAMES[name], Value: value, Type: 'SecureString', Overwrite: true }));
  cache.set(name, { value, until: Date.now() + 300_000 });
}

const editor = createEditor({
  page,
  font,
  origin: new URL(SITE_URL).origin,
  project: process.env.SANITY_PROJECT_ID ?? '',
  dataset: process.env.SANITY_DATASET ?? '',
  repo: process.env.GITHUB_REPO ?? '',
  secret,
  store,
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
