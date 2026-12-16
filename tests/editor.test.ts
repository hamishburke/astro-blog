import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEditor, type SecretName } from '../infra/functions/editor/app';

const PASSWORD = 'correct-horse-battery-staple';
const ORIGIN = 'https://hamishburke.com';
const page = readFileSync(new URL('../infra/functions/editor/page.html', import.meta.url), 'utf8');
const gay = { id: 'book-the-gay-science', rev: 'r1', title: 'The Gay Science', status: 'reading' };
const ASSET_ID = `image-${'b'.repeat(40)}-800x600-jpg`;
const plain = (key: string, text: string, style = 'normal') =>
  ({ _type: 'block', _key: key, style, markDefs: [], children: [{ _type: 'span', _key: `${key}s`, text, marks: [] }] });
const linked = {
  _type: 'block', _key: 'k2', style: 'normal', markDefs: [{ _key: 'l1', _type: 'link', href: 'https://example.com' }],
  children: [{ _type: 'span', _key: 'a', text: 'See ', marks: [] }, { _type: 'span', _key: 'b', text: 'this', marks: ['l1'] }],
};
const city = {
  _id: 'workStory-the-city', _type: 'workStory', _rev: 'w1', introduction: 'It runs on AI Office.',
  introductionLink: { text: 'AI Office', href: 'https://example.com' },
  body: [plain('k1', 'Why', 'h2'), linked],
  evidence: [{ _key: 'e1', _type: 'evidenceItem', image: { _type: 'image', asset: { _ref: ASSET_ID }, hotspot: { x: 0.4 } }, alt: 'Old', label: 'Floor' }],
};
const aboutDoc = { _id: 'aboutPage', _type: 'aboutPage', _rev: 'a1', largeCopy: [plain('c1', 'I work at Alphero.')], projects: [{ _key: 'p0' }, { _key: 'p1' }] };
const listed = {
  id: city._id, rev: 'w1', title: 'The City', link: 'AI Office', body: city.body, cover: null, draft: false,
  photos: [{ key: 'e1', url: 'https://cdn.sanity.io/x.jpg', alt: 'Old', label: 'Floor', heading: null, caption: null }],
};

type Secrets = Partial<Record<SecretName, string | undefined>>;

function setup(options: { secrets?: Secrets; mutate?: number; cover?: boolean; github?: number; dryRun?: number } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const secrets = new Map(
    Object.entries({ password: PASSWORD, sanity: 'token', ...options.secrets }).filter(([, value]) => value !== undefined),
  ) as Map<SecretName, string>;
  let now = Date.UTC(2026, 11, 15);
  const fake = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes('api.github.com')) return new Response(null, { status: options.github ?? 204 });
    if (url.includes('dryRun=true')) return Response.json({}, { status: options.dryRun ?? 200 });
    if (url.includes('/data/query/')) {
      const query = new URL(url).searchParams.get('query') ?? '';
      if (query.includes('"docs"')) return Response.json({ result: { docs: [city, aboutDoc], all: [{ id: 'workStory-the-city', order: 0, slug: 'the-city' }, { id: 'workStory-piano', order: -3, slug: 'piano' }] } });
      if (query.includes('"books"')) {
        return Response.json({ result: { books: [gay], work: [listed], about: { id: 'aboutPage', rev: 'a1', heading: 'Hi', body: aboutDoc.largeCopy, projects: [{ key: 'p0', heading: 'One', body: 'Two' }], background: { heading: 'B', paragraphs: ['P'] } } } });
      }
      return Response.json({ result: [gay] });
    }
    if (url.includes('/data/mutate/')) return Response.json({}, { status: options.mutate ?? 200 });
    if (url.includes('/assets/images/')) return Response.json({ document: { _id: `image-${'a'.repeat(40)}-300x450-jpg` } });
    if (url.includes('covers.openlibrary.org')) {
      return options.cover === false
        ? new Response('', { status: 404 })
        : new Response(new Uint8Array(5000), { headers: { 'content-type': 'image/jpeg' } });
    }
    return Response.json({
      docs: [
        { title: 'No cover', author_name: ['A'] },
        { title: 'Also sprach Zarathustra', author_name: ['Friedrich Nietzsche'], cover_i: 1, editions: { docs: [{ title: 'Thus Spoke Zarathustra', cover_i: 2 }] } },
      ],
    });
  };
  const editor = createEditor({
    page, font: new Uint8Array(), origin: ORIGIN, project: 'p', dataset: 'd', repo: 'hamishburke/astro-blog',
    secret: async (name) => secrets.get(name),
    store: async (name, value) => {
      if (value === undefined) secrets.delete(name);
      else secrets.set(name, value);
    },
    fetch: fake as typeof fetch,
    now: () => now,
  });
  const get = (path: string, cookie = '') => editor(new Request(`https://fn.test${path}`, { headers: { cookie } }));
  const post = (path: string, body: unknown, cookie = '', origin: string | null = ORIGIN) =>
    editor(new Request(`https://fn.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { cookie, ...(origin ? { origin } : {}) } }));
  const signIn = async () => (await post('/edit/api/login', { password: PASSWORD })).headers.get('set-cookie')!.split(';')[0]!;
  const mutations = () => JSON.parse(String(calls.find((c) => c.url.includes('/data/mutate/'))?.init.body)).mutations;
  const dispatches = () => calls.filter((c) => c.url.includes('api.github.com'));
  return { get, post, call: editor, signIn, calls, secrets, mutations, dispatches, now: () => now, later: (ms: number) => { now += ms; } };
}

test('the page carries a fresh nonce, forbids framing and stays out of search', async () => {
  const { get } = setup();
  const [one, two] = [await get('/edit'), await get('/edit')];
  const policy = one.headers.get('content-security-policy')!;
  const nonce = /script-src 'nonce-([^']+)'/.exec(policy)![1]!;
  const html = await one.text();
  assert.ok(html.includes(`<script nonce="${nonce}">`));
  assert.ok(!html.includes('__NONCE__'));
  assert.notEqual(policy, two.headers.get('content-security-policy'));
  assert.match(policy, /frame-ancestors 'none'/);
  assert.equal(one.headers.get('x-robots-tag'), 'noindex');
  // The policy would silently drop an inline style attribute.
  assert.doesNotMatch(html, /\sstyle="/);
});

test('nothing but the page answers without signing in, and Sanity is never asked', async () => {
  const { get, post, calls } = setup();
  for (const response of [
    await get('/edit/api/books'), await get('/edit/api/search?q=camus'), await post('/edit/api/publish', {}),
    await get('/edit/api/books', '__Secure-edit=99999999999999.forged'), await get('/edit/api/books', '__Secure-edit=99999999999999.'),
  ]) assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
});

test('signing in sets a locked-down cookie that works, then expires', async () => {
  const { get, post, signIn, later } = setup();
  assert.equal((await post('/edit/api/login', { password: 'wrong' })).status, 401);
  assert.equal((await post('/edit/api/login', {})).status, 401);
  const header = (await post('/edit/api/login', { password: PASSWORD })).headers.get('set-cookie')!;
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/edit']) assert.ok(header.includes(flag), flag);
  const cookie = await signIn();
  assert.equal((await get('/edit/api/books', cookie)).status, 200);
  const [name, value] = cookie.split('=');
  assert.equal((await get('/edit/api/books', `${name}=9${value}`)).status, 401);
  later(181 * 24 * 60 * 60 * 1000);
  assert.equal((await get('/edit/api/books', cookie)).status, 401);
});

test('a new password ends old sessions, and a missing or short one locks the editor', async () => {
  const cookie = await setup().signIn();
  assert.equal((await setup({ secrets: { password: 'another-long-password-here' } }).get('/edit/api/books', cookie)).status, 401);
  for (const password of [undefined, '', 'short']) {
    assert.equal((await setup({ secrets: { password } }).post('/edit/api/login', { password: password ?? '' })).status, 503);
  }
});

test('a post from another site, or with no origin, is refused', async () => {
  const { post, signIn } = setup();
  const cookie = await signIn();
  for (const origin of ['https://evil.example', 'https://www.hamishburke.com', null]) {
    assert.equal((await post('/edit/api/publish', {}, cookie, origin)).status, 400);
  }
});

test('publishing sends one transaction, pinned to the revisions it was made against', async () => {
  const { post, signIn, mutations, calls } = setup();
  const response = await post('/edit/api/publish', {
    change: [{ id: gay.id, rev: 'r1', set: { status: 'stopped', note: ' Had to return it. ', order: 0, title: 'ignored' } }],
    add: [{ id: 'book-new-1', title: 'Piranesi', author: 'Susanna Clarke', status: 'reading', order: 0, cover: 7 }],
  }, await signIn());
  assert.equal(response.status, 200);
  const [patch, created] = mutations();
  assert.deepEqual(patch, { patch: { id: gay.id, ifRevisionID: 'r1', set: { status: 'stopped', note: 'Had to return it.', order: 0 } } });
  assert.equal(created.create._type, 'book');
  assert.equal(created.create.coverImage.asset._ref, `image-${'a'.repeat(40)}-300x450-jpg`);
  assert.equal(calls.filter((c) => c.url.includes('/data/mutate/')).length, 1);
});

test('a book saves without a cover when Open Library has none', async () => {
  const { post, signIn, mutations } = setup({ cover: false });
  await post('/edit/api/publish', { add: [{ id: 'book-new-1', title: 'T', author: 'A', status: 'read', order: 0, cover: 7 }] }, await signIn());
  assert.equal('coverImage' in mutations()[0].create, false);
});

test('only known books can be changed or removed, and only with valid values', async () => {
  const { post, signIn, calls } = setup();
  const cookie = await signIn();
  const set = { status: 'read' };
  const cases: [unknown, number][] = [
    [{}, 400],
    [{ change: [{ id: 'aboutPage', rev: 'r', set }] }, 409],
    [{ remove: [{ id: 'siteSettings', rev: 'r' }] }, 409],
    [{ change: [{ id: 'drafts.x', rev: 'r', set }] }, 400],
    [{ change: [{ id: gay.id, rev: 'r1', set: { status: 'burned' } }] }, 400],
    [{ change: [{ id: gay.id, rev: 'r1', set: { title: 'New' } }] }, 400],
    [{ change: [{ id: gay.id, set }] }, 400],
    [{ add: [{ id: 'n', title: '', author: 'A', status: 'read', order: 0 }] }, 400],
    [{ add: [{ id: 'n', title: 'T', author: 'A', status: 'read', order: 0, link: 'javascript:alert(1)' }] }, 400],
  ];
  for (const [body, status] of cases) assert.equal((await post('/edit/api/publish', body, cookie)).status, status, JSON.stringify(body));
  assert.equal(calls.some((c) => c.url.includes('/data/mutate/')), false);
});

test('a book edited elsewhere stops the publish, and a missing token says so', async () => {
  const change = [{ id: gay.id, rev: 'old', set: { status: 'read' } }];
  const clash = setup({ mutate: 409 });
  const response = await clash.post('/edit/api/publish', { change }, await clash.signIn());
  assert.deepEqual([response.status, await response.json()], [409, { error: 'changed_elsewhere' }]);
  const bare = setup({ secrets: { sanity: undefined } });
  assert.deepEqual(await (await bare.get('/edit/api/books', await bare.signIn())).json(), { error: 'no_sanity_token' });
});

test('search prefers the English edition and puts books with covers first', async () => {
  const { get, signIn } = setup();
  const { results } = await (await get('/edit/api/search?q=zarathustra', await signIn())).json() as { results: { title: string; cover: number | null }[] };
  assert.deepEqual(results.map((r) => [r.title, r.cover]), [['Thus Spoke Zarathustra', 2], ['No cover', null]]);
});

test('a setup code chooses the password once, then stops working', async () => {
  const code = '123456789012';
  const { post, get, secrets } = setup({ secrets: { password: undefined, setup: `${Date.UTC(2026, 11, 16)}:${code}` } });
  assert.equal((await get('/edit/api/books')).status, 503);
  const choose = (body: unknown) => post('/edit/api/setup', body);
  assert.equal((await choose({ code: '000000000000', password: 'a-long-enough-password-1' })).status, 401);
  assert.equal((await choose({ code, password: 'short' })).status, 400);
  const response = await choose({ code: '1234 5678 9012', password: ' a-long-enough-password-1 ' });
  assert.equal(response.status, 200);
  assert.equal(secrets.get('password'), 'a-long-enough-password-1');
  assert.equal(secrets.has('setup'), false);
  assert.equal((await get('/edit/api/books', response.headers.get('set-cookie')!.split(';')[0])).status, 200);
  assert.equal((await choose({ code, password: 'another-long-password-2' })).status, 401);
});

test('an expired setup code, or one from another site, is refused', async () => {
  const code = '123456789012';
  const expired = setup({ secrets: { setup: `${Date.UTC(2026, 11, 14)}:${code}` } });
  assert.equal((await expired.post('/edit/api/setup', { code, password: 'a-long-enough-password-1' })).status, 401);
  const fresh = setup({ secrets: { setup: `${Date.UTC(2026, 11, 16)}:${code}` } });
  assert.equal((await fresh.post('/edit/api/setup', { code, password: 'a-long-enough-password-1' }, '', 'https://evil.example')).status, 400);
  assert.equal(fresh.secrets.get('password'), PASSWORD);
});

test('settings say what is connected, and only a signed-in post can change them', async () => {
  const { get, post, signIn, secrets } = setup();
  const cookie = await signIn();
  assert.deepEqual(await (await get('/edit/api/settings', cookie)).json(), { sanity: 'connected', github: 'missing' });
  assert.equal((await post('/edit/api/settings', { github: 'x' })).status, 401);
  assert.equal((await post('/edit/api/settings', { github: 'x' }, cookie, 'https://evil.example')).status, 400);
  assert.equal(secrets.has('github'), false);
});

test('a Sanity token is saved only once a dry run shows it can write', async () => {
  const refused = setup({ dryRun: 403 });
  const response = await refused.post('/edit/api/settings', { sanity: 'viewer' }, await refused.signIn());
  assert.deepEqual([response.status, await response.json()], [400, { error: 'token_refused' }]);
  assert.equal(refused.secrets.get('sanity'), 'token');
  const fine = setup();
  assert.equal((await fine.post('/edit/api/settings', { sanity: ' editor ' }, await fine.signIn())).status, 200);
  assert.equal(fine.secrets.get('sanity'), 'editor');
  assert.ok(fine.calls.some((c) => c.url.includes('dryRun=true')));
  assert.equal(fine.calls.some((c) => c.url.includes('/data/mutate/') && !c.url.includes('dryRun')), false);
});

test('a GitHub token is saved only once it has started a deploy', async () => {
  const refused = setup({ github: 403 });
  assert.equal((await refused.post('/edit/api/settings', { github: 'bad' }, await refused.signIn())).status, 400);
  assert.equal(refused.secrets.has('github'), false);
  const fine = setup();
  assert.equal((await fine.post('/edit/api/settings', { github: 'good' }, await fine.signIn())).status, 200);
  assert.equal(fine.secrets.get('github'), 'good');
  const [call] = fine.dispatches();
  assert.equal(call!.url, 'https://api.github.com/repos/hamishburke/astro-blog/actions/workflows/deploy-aws.yml/dispatches');
  assert.equal((call!.init.headers as Record<string, string>).authorization, 'Bearer good');
  assert.deepEqual(JSON.parse(String(call!.init.body)), { ref: 'main' });
});

test('a publish starts a deploy when GitHub is connected, and says so when it is not', async () => {
  const change = [{ id: gay.id, rev: 'r1', set: { status: 'stopped' } }];
  const off = setup();
  assert.equal(((await (await off.post('/edit/api/publish', { change }, await off.signIn())).json()) as { deploy: string }).deploy, 'off');
  const on = setup({ secrets: { github: 'good' } });
  assert.equal(((await (await on.post('/edit/api/publish', { change }, await on.signIn())).json()) as { deploy: string }).deploy, 'started');
  assert.equal(on.dispatches().length, 1);
  const broken = setup({ secrets: { github: 'expired' }, github: 401 });
  const saved = await broken.post('/edit/api/publish', { change }, await broken.signIn());
  assert.deepEqual([saved.status, ((await saved.json()) as { deploy: string }).deploy], [200, 'failed']);
});

test('/edit/ and /edit/setup lead to the editor', async () => {
  const { get } = setup();
  for (const path of ['/edit/', '/edit/setup']) {
    const response = await get(path);
    assert.deepEqual([response.status, response.headers.get('location')], [301, '/edit']);
  }
});

const publishing = async (body: unknown, options = {}) => {
  const editor = setup(options);
  const response = await editor.post('/edit/api/publish', body, await editor.signIn());
  return { response, status: response.status, mutations: response.ok ? editor.mutations() : [], editor };
};

test('the page reads projects and About, and marks rich text it must not touch', async () => {
  const { get, signIn } = setup();
  const data = (await (await get('/edit/api/content', await signIn())).json()) as {
    work: { blocks: { key: string; text: string; locked: boolean }[]; photos: { heading: string }[] }[];
    about: { blocks: unknown[]; background: { paragraphs: string[] } };
  };
  assert.deepEqual(data.work[0]!.blocks, [
    { key: 'k1', style: 'h2', text: 'Why', locked: false },
    { key: 'k2', style: 'normal', text: 'See this', locked: true },
  ]);
  assert.equal(data.work[0]!.photos[0]!.heading, '');
  assert.deepEqual(data.about.background.paragraphs, ['P']);
});

test('a project edit keeps locked text and photo crops, and drops a link whose phrase is gone', async () => {
  const { status, mutations } = await publishing({
    work: [{
      id: city._id, rev: 'w1', first: true,
      set: { title: ' The City ', introduction: 'It runs on its own now.' },
      blocks: [{ key: 'k2', keep: true }, { key: 'k1', style: 'h2', text: 'What changed' }, { key: 'n1', style: 'normal', text: 'A new paragraph.' }],
      photos: [{ key: 'e1', alt: 'A floor of desks', label: '' }, { key: 'n2', asset: ASSET_ID, alt: 'New', caption: 'From the phone' }],
    }],
  });
  assert.equal(status, 200);
  const { patch } = mutations[0];
  assert.equal(patch.ifRevisionID, 'w1');
  assert.equal(patch.set.title, 'The City');
  assert.equal(patch.set.order, -4);
  assert.deepEqual(patch.unset, ['introductionLink']);
  assert.deepEqual(patch.set.body.map((block: { _key: string }) => block._key), ['k2', 'k1', 'n1']);
  assert.deepEqual(patch.set.body[0], linked);
  assert.equal(patch.set.body[1].children[0].text, 'What changed');
  assert.deepEqual(patch.set.evidence[0], { _key: 'e1', _type: 'evidenceItem', image: city.evidence[0]!.image, alt: 'A floor of desks' });
  assert.deepEqual(patch.set.evidence[1].image.asset._ref, ASSET_ID);
});

test('a project edit that would break the page or the build is refused', async () => {
  const work = (entry: object) => ({ work: [{ id: city._id, rev: 'w1', ...entry }] });
  const cases: [object, number][] = [
    [work({ blocks: [{ key: 'k2', style: 'normal', text: 'Rewritten without its link' }] }), 400],
    [work({ blocks: [{ key: 'gone', keep: true }] }), 409],
    [work({ blocks: [] }), 400],
    [work({ set: { summary: 'x'.repeat(181) } }), 400],
    [work({ set: { title: '' } }), 400],
    [work({ set: { kind: 'hobby' } }), 400],
    [work({ photos: [{ key: 'e1', alt: '' }] }), 400],
    [work({ photos: [{ key: 'n2', asset: 'image-nope', alt: 'x' }] }), 400],
    [{ work: [{ id: 'aboutPage', rev: 'a1', set: { title: 'x' } }] }, 409],
    [{ work: [{ id: 'workStory-missing', rev: 'r', set: { title: 'x' } }] }, 409],
  ];
  for (const [body, expected] of cases) {
    const { status, editor } = await publishing(body);
    assert.equal(status, expected, JSON.stringify(body));
    assert.equal(editor.calls.some((c) => c.url.includes('/data/mutate/')), false);
  }
});

test('a new project needs everything the build needs, and gets a unique slug and order', async () => {
  const project = {
    id: 'workStory-new-abc123',
    set: { title: 'Piano', descriptor: 'A thing', kind: 'independent', summary: 'S', introduction: 'I', role: 'R', result: 'Out' },
    cover: { asset: ASSET_ID, alt: 'A keyboard' },
    blocks: [{ key: 'b1', style: 'normal', text: 'It plays.' }],
  };
  assert.equal((await publishing({ work: [{ ...project, cover: undefined }] })).status, 400);
  assert.equal((await publishing({ work: [{ ...project, set: { ...project.set, role: '' } }] })).status, 400);
  assert.equal((await publishing({ work: [{ ...project, blocks: [] }] })).status, 400);
  assert.equal((await publishing({ work: [{ ...project, id: 'workStory-the-city' }] })).status, 400);
  const { status, mutations } = await publishing({ work: [project] });
  assert.equal(status, 200);
  const { create } = mutations[0];
  assert.deepEqual([create._type, create.slug.current, create.order, create.date], ['workStory', 'piano-2', -4, '2026-12-15']);
  assert.deepEqual(create.cover, { kind: 'image', alt: 'A keyboard', image: { _type: 'image', asset: { _type: 'reference', _ref: ASSET_ID } } });
  assert.equal('evidence' in create, false);
});

test('undo can put a project back in its old place, unless another project has it', async () => {
  const back = await publishing({ work: [{ id: city._id, rev: 'w1', order: 7 }] });
  assert.equal(back.mutations[0].patch.set.order, 7);
  assert.equal((await publishing({ work: [{ id: city._id, rev: 'w1', order: -3 }] })).status, 409);
});

test('About edits patch only what changed, by key', async () => {
  const { status, mutations } = await publishing({
    about: {
      rev: 'a1', set: { heading: 'New heading' },
      blocks: [{ key: 'c1', style: 'normal', text: 'I work at Alphero, still.' }],
      projects: [{ key: 'p1', body: 'Changed' }],
      background: { paragraphs: ['One', 'Two'] },
    },
  });
  assert.equal(status, 200);
  const { set, ifRevisionID } = mutations[0].patch;
  assert.equal(ifRevisionID, 'a1');
  assert.equal(set.heading, 'New heading');
  assert.equal(set['projects[_key=="p1"].body'], 'Changed');
  assert.deepEqual(set['background.paragraphs'], ['One', 'Two']);
  assert.equal(set.largeCopy[0].children[0].text, 'I work at Alphero, still.');
  assert.equal((await publishing({ about: { rev: 'a1', projects: [{ key: 'p9', body: 'x' }] } })).status, 409);
  assert.equal((await publishing({ about: { rev: 'a1', background: { paragraphs: [] } } })).status, 400);
});

test('a photo upload needs an image and becomes a Sanity asset', async () => {
  const editor = setup();
  const cookie = await editor.signIn();
  const upload = (type: string, size: number) =>
    editor.call(new Request('https://fn.test/edit/api/image', {
      method: 'POST', body: new Uint8Array(size), headers: { cookie, origin: ORIGIN, 'content-type': type },
    }));
  assert.equal((await upload('text/html', 5000)).status, 400);
  assert.equal((await upload('image/jpeg', 5_000_000)).status, 413);
  const saved = await upload('image/jpeg', 5000);
  assert.equal(saved.status, 200);
  assert.match(((await saved.json()) as { asset: string }).asset, /^image-/);
  const sent = editor.calls.filter((c) => c.url.includes('/assets/images/'));
  assert.equal(sent.length, 1);
  assert.equal((sent[0]!.init.headers as Record<string, string>)['content-type'], 'image/jpeg');
});
