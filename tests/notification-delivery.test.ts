import assert from 'node:assert/strict';
import test from 'node:test';
import { handleContact, handleRecommend } from '../src/server/forms';
import { sendNotification } from '../src/server/email';

const recommend = ({ request }: { request: Request }) => handleRecommend(request);
const contact = ({ request }: { request: Request }) => handleContact(request);

/** Exercise the real handlers and the Resend request with no external writes. */
test('notifications reach Hamish as plain text, and a Resend failure is reported', async (t) => {
  const previous = { key: process.env.RESEND_API_KEY, from: process.env.NOTIFICATION_FROM };
  process.env.RESEND_API_KEY = 'test-resend-key';
  process.env.NOTIFICATION_FROM = 'Website <notifications@hamishburke.com>';
  const emails: Record<string, unknown>[] = [];
  let emailFails = false;
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, 'api.resend.com');
    emails.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(emailFails ? { error: 'failure' } : { id: 'sent-email' }), { status: emailFails ? 400 : 200 });
  });
  t.mock.method(console, 'error', () => {});
  const request = (path: string, body: unknown, form = false) => new Request(`https://hamishburke.com/api/${path}`, {
    method: 'POST', headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
    body: form ? new URLSearchParams(body as Record<string, string>).toString() : JSON.stringify(body),
  });
  try {
    assert.equal((await recommend({ request: request('recommend', { title: 'A <book>' }) })).status, 200);
    assert.equal(emails[0]?.text, 'Someone recommended:\n\nA <book>\n\nSent from the reading page on hamishburke.com.');
    assert.deepEqual(emails[0]?.to, ['hamish@hamishburke.com']);
    assert.equal(emails[0]?.html, undefined);

    const sent = await contact({ request: request('contact', { email: 'reader@example.com' }, true) });
    assert.equal(sent.headers.get('location'), '/contact/sent');
    assert.equal(emails[1]?.reply_to, 'reader@example.com');

    emailFails = true;
    assert.equal((await recommend({ request: request('recommend', { title: 'Lost to a failure' }) })).status, 503);
    assert.equal((await contact({ request: request('contact', { email: 'reader@example.com' }) })).status, 503);
    const failed = await recommend({ request: request('recommend', { title: 'Lost' }, true) });
    assert.equal(failed.headers.get('location'), '/reading/failed');

    delete process.env.RESEND_API_KEY;
    await assert.rejects(sendNotification('Test', 'Test'), /not configured/);
  } finally {
    for (const [name, value] of Object.entries({ RESEND_API_KEY: previous.key, NOTIFICATION_FROM: previous.from })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
