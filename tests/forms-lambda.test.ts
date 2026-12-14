import assert from 'node:assert/strict';
import test from 'node:test';
import { hasOriginSecret, toRequest, toResult } from '../infra/functions/http';

const event = (overrides: Record<string, unknown> = {}) => ({
  rawPath: '/api/contact',
  rawQueryString: '',
  headers: { host: 'abc.lambda-url.ap-southeast-2.on.aws', 'content-type': 'application/x-www-form-urlencoded', origin: 'https://hamishburke.com' },
  body: 'email=a%40example.com',
  requestContext: { http: { method: 'POST' } },
  ...overrides,
});

test('a Function URL event becomes a Request with its method, headers and body', async () => {
  const request = toRequest(event());
  assert.equal(request.method, 'POST');
  assert.equal(request.url, 'https://abc.lambda-url.ap-southeast-2.on.aws/api/contact');
  assert.equal(request.headers.get('origin'), 'https://hamishburke.com');
  assert.equal(await request.text(), 'email=a%40example.com');
});

test('a base64 body is decoded', async () => {
  const request = toRequest(event({ body: Buffer.from('title=Dune').toString('base64'), isBase64Encoded: true }));
  assert.equal(await request.text(), 'title=Dune');
});

test('a Response becomes a Function URL result', async () => {
  const result = await toResult(new Response(null, { status: 303, headers: { location: '/contact/sent' } }));
  assert.deepEqual(result, { statusCode: 303, headers: { location: '/contact/sent' }, body: '' });
});

test('the origin secret must be present and exact', () => {
  const withSecret = (value?: string) => new Request('https://x.test', { headers: value ? { 'x-origin-verify': value } : {} });
  assert.equal(hasOriginSecret(withSecret('s3cret'), 's3cret'), true);
  assert.equal(hasOriginSecret(withSecret('s3cre'), 's3cret'), false);
  assert.equal(hasOriginSecret(withSecret('s3crex'), 's3cret'), false);
  assert.equal(hasOriginSecret(withSecret(), 's3cret'), false);
  assert.equal(hasOriginSecret(withSecret('anything'), undefined), false);
});
