/**
 * Conversion between a Lambda Function URL event and the Fetch API's Request
 * and Response, so the form handlers in `src/server/forms.ts` run unchanged.
 *
 * Only the fields this function uses are typed, rather than pulling in
 * `@types/aws-lambda` for two shapes.
 */

/** Function URL request, payload format 2.0. */
export interface UrlEvent {
  readonly rawPath: string;
  readonly rawQueryString?: string;
  readonly headers?: Readonly<Record<string, string | undefined>>;
  readonly body?: string;
  readonly isBase64Encoded?: boolean;
  readonly requestContext: { readonly http: { readonly method: string } };
}

export interface UrlResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

/**
 * The URL is built from the Host header, which behind CloudFront is the
 * function's own `*.lambda-url.*.on.aws` address. The handlers only use it for
 * the origin comparison, which also accepts the site's own origin.
 */
export function toRequest(event: UrlEvent): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(event.headers ?? {})) {
    if (value !== undefined) headers.set(name, value);
  }
  const host = headers.get('host') ?? 'localhost';
  const query = event.rawQueryString ? `?${event.rawQueryString}` : '';
  const method = event.requestContext.http.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && event.body !== undefined;
  const body = hasBody
    ? event.isBase64Encoded
      ? Buffer.from(event.body!, 'base64')
      : event.body
    : undefined;
  return new Request(`https://${host}${event.rawPath}${query}`, { method, headers, body });
}

export async function toResult(response: Response): Promise<UrlResult> {
  const headers: Record<string, string> = {};
  response.headers.forEach((value, name) => {
    headers[name] = value;
  });
  return { statusCode: response.status, headers, body: await response.text() };
}

/**
 * Compares the shared secret CloudFront adds as a custom origin header, in
 * constant time so the comparison does not leak how much of a guess matched.
 */
export function hasOriginSecret(request: Request, secret: string | undefined): boolean {
  const given = request.headers.get('x-origin-verify');
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}
