import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRecommend } from '../src/server/forms';

const POST = ({ request }: { request: Request }) => handleRecommend(request);

function post(body: string): Promise<Response> {
  return POST({ request: new Request('https://hamishburke.com/api/recommend', { method: 'POST', body }) });
}

test('POST /api/recommend rejects malformed JSON', async () => {
  const response = await post('{not json');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'bad_json' });
});

test('POST /api/recommend rejects an empty or missing title', async () => {
  assert.equal((await post(JSON.stringify({}))).status, 400);
  assert.equal((await post(JSON.stringify({ title: '   ' }))).status, 400);
  assert.equal((await post(JSON.stringify({ title: 7 }))).status, 400);
});

test('POST /api/recommend rejects an oversized body before parsing', async () => {
  const response = await post(JSON.stringify({ title: 'x'.repeat(5000) }));
  assert.equal(response.status, 413);
});

test('POST /api/recommend reports unavailable when email delivery is not configured', async () => {
  const response = await post(JSON.stringify({ title: 'The Myth of Sisyphus' }));
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.error, 'unavailable');
});

function postForm(title: string): Promise<Response> {
  return POST({
    request: new Request('https://hamishburke.com/api/recommend', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ title }).toString(),
    }),
  });
}

test('native redirects follow the media type, not its casing or parameter values', async () => {
  const submit = (contentType: string) => POST({
    request: new Request('https://hamishburke.com/api/recommend', {
      method: 'POST', headers: { 'content-type': contentType }, body: 'title=',
    }),
  });
  const form = await submit('Application/X-WWW-Form-Urlencoded; charset=UTF-8');
  assert.equal(form.status, 303);
  assert.equal(form.headers.get('location'), '/reading/failed');
  const json = await submit('application/json; note="application/x-www-form-urlencoded"');
  assert.equal(json.status, 400);
  assert.deepEqual(await json.json(), { error: 'bad_json' });
});

test('a form-encoded post redirects instead of answering JSON, so the form works without scripts', async () => {
  const response = await postForm('The Myth of Sisyphus');

  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/reading/failed');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('a form-encoded post with an unusable title redirects to the failure page', async () => {
  assert.equal((await postForm('   ')).headers.get('location'), '/reading/failed');
  assert.equal((await postForm('')).headers.get('location'), '/reading/failed');
});

test('a form-encoded post is not answered with a JSON body', async () => {
  const response = await postForm('A Book');

  assert.equal(await response.text(), '');
  assert.equal(response.headers.get('content-type'), null);
});

test('recommendation bounds native form bodies too', async () => {
  assert.equal((await postForm('x'.repeat(3000))).headers.get('location'), '/reading/failed');
});

test('recommendation rejects null payloads and cross-origin JSON', async () => {
  assert.equal((await post('null')).status, 400);
  const response = await POST({ request: new Request('https://hamishburke.com/api/recommend', {
    method: 'POST', headers: { origin: 'https://elsewhere.example' }, body: JSON.stringify({ title: 'A Book' }),
  }) });
  assert.equal(response.status, 400);
});

test('recommendation accepts the site origin even when the request URL is the Lambda address', async () => {
  const response = await POST({ request: new Request('https://abc.lambda-url.ap-southeast-2.on.aws/api/recommend', {
    method: 'POST', headers: { origin: 'https://hamishburke.com' }, body: JSON.stringify({ title: '' }),
  }) });
  // Past the origin check: rejected for the empty title, not for where it came from.
  assert.deepEqual(await response.json(), { error: 'invalid_title', maxLength: 200 });
});
