/**
 * The phone editor at /edit, as a plain Fetch handler: one page, a password
 * login, and the reading list. Sanity stays the store; this is the only way in
 * that Hamish has to look at.
 *
 * Everything outside (Sanity, Open Library, the clock) arrives through
 * `EditorDeps`, so `tests/editor.test.ts` runs it without a network.
 *
 * Never answer 403 or 404: CloudFront replaces both with the HTML 404 page.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const STATUSES = ['reading', 'to-read', 'read', 'stopped'] as const;
export type Status = (typeof STATUSES)[number];

export interface EditorDeps {
  /** The page, with __NONCE__ wherever its script and style tags need one. */
  readonly page: string;
  readonly font: Uint8Array;
  readonly origin: string;
  readonly project: string;
  readonly dataset: string;
  /** Undefined until the parameter exists: the page then says it isn't set up. */
  readonly password: () => Promise<string | undefined>;
  readonly sanityToken: () => Promise<string | undefined>;
  readonly fetch: typeof fetch;
  readonly now: () => number;
}

const COOKIE = '__Secure-edit';
const SESSION_SECONDS = 180 * 24 * 60 * 60;
const MAX_BODY = 200_000;
const MAX_COVER = 8_000_000;
const API_VERSION = '2024-01-01';

const ID = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;
const ASSET = /^image-[a-f0-9]{40}-\d+x\d+-[a-z]+$/;

class Refused extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...headers },
  });

const hash = (value: string) => createHash('sha256').update(value).digest();
const same = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

/** Signed with a key derived from the password, so a new password ends every session. */
const sign = (password: string, expires: string) =>
  createHmac('sha256', password).update(`edit-session|${expires}`).digest('base64url');

function signedIn(request: Request, password: string, now: number): boolean {
  const pair = (request.headers.get('cookie') ?? '').split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`));
  const [expires, signature] = pair?.slice(COOKIE.length + 1).split('.') ?? [];
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < now) return false;
  return same(signature, sign(password, expires));
}

const cookie = (value: string, age: number) =>
  `${COOKIE}=${value}; Path=/edit; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw new Refused(413, 'too_large');
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Falls through to the refusal below.
  }
  throw new Refused(400, 'bad_body');
}

// ------------------------------------------------------------- validating input

type Fields = Record<string, unknown>;

const bad = (field: string): never => {
  throw new Refused(400, `invalid_${field}`);
};
const object = (value: unknown, field: string): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : bad(field);
const list = (value: unknown, field: string): unknown[] =>
  value === undefined ? [] : Array.isArray(value) && value.length <= 200 ? value : bad(field);
const text = (value: unknown, field: string, max: number, required = false): string => {
  if (typeof value !== 'string' || value.length > max) return bad(field);
  const clean = value.trim();
  return required && !clean ? bad(field) : clean;
};
/** Drafts and system documents contain a dot after the prefix; books never do. */
const bookId = (value: unknown): string =>
  typeof value === 'string' && ID.test(value) && !value.includes('.') ? value : bad('id');
const status = (value: unknown): Status =>
  STATUSES.includes(value as Status) ? (value as Status) : bad('status');
const order = (value: unknown): number =>
  Number.isInteger(value) && Math.abs(value as number) < 10_000 ? (value as number) : bad('order');
const image = (ref: string) => ({ _type: 'image', asset: { _type: 'reference', _ref: ref } });

/** The only fields the editor may change on an existing book. */
function edits(value: unknown): Fields {
  const input = object(value, 'fields');
  const out: Fields = {};
  if ('status' in input) out.status = status(input.status);
  if ('note' in input) out.note = text(input.note, 'note', 5000);
  if ('order' in input) out.order = order(input.order);
  return Object.keys(out).length > 0 ? out : bad('fields');
}

// --------------------------------------------------------------------- handler

export function createEditor(deps: EditorDeps): (request: Request) => Promise<Response> {
  const sanity = async (path: string, init: RequestInit = {}): Promise<Fields> => {
    const token = await deps.sanityToken();
    if (!token) throw new Refused(503, 'no_sanity_token');
    const response = await deps.fetch(`https://${deps.project}.api.sanity.io/v${API_VERSION}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init.headers as Record<string, string>), authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 409) throw new Refused(409, 'changed_elsewhere');
    if (response.status === 401 || response.status === 403) throw new Refused(503, 'sanity_refused');
    if (!response.ok) {
      console.error(`Sanity answered ${response.status}`);
      throw new Refused(502, 'sanity_failed');
    }
    return (await response.json()) as Fields;
  };

  const books = async (): Promise<Fields[]> => {
    const query = `*[_type == "book" && !(_id in path("drafts.**"))]{
      "id": _id, "rev": _rev, title, author, status, "note": coalesce(note, ""),
      "link": coalesce(link, ""), "sharedNote": coalesce(sharedNote, ""), order,
      "asset": coverImage.asset._ref, "cover": coverImage.asset->url
    }`;
    const data = await sanity(`/data/query/${deps.dataset}?query=${encodeURIComponent(query)}&perspective=raw`);
    return data.result as Fields[];
  };

  const search = async (q: string): Promise<Fields[]> => {
    const params = new URLSearchParams({
      q, lang: 'en', limit: '20',
      fields: 'key,title,author_name,cover_i,editions,editions.title,editions.cover_i',
    });
    const response = await deps
      .fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(12_000) })
      .catch(() => undefined);
    if (!response?.ok) throw new Refused(502, 'search_failed');
    const data = (await response.json()) as { docs?: Fields[] };
    return (data.docs ?? [])
      .map((doc) => {
        const edition = (doc.editions as { docs?: Fields[] } | undefined)?.docs?.[0];
        const authors = Array.isArray(doc.author_name) ? doc.author_name : [];
        return {
          title: String(edition?.title ?? doc.title ?? '').replace(/\.$/, ''),
          author: String(authors[0] ?? ''),
          cover: edition?.cover_i ?? doc.cover_i ?? null,
        };
      })
      .filter((book) => book.title && book.author)
      // Entries with a cover are nearly always the real edition.
      .sort((a, b) => Number(Boolean(b.cover)) - Number(Boolean(a.cover)))
      .slice(0, 10);
  };

  /** Copies an Open Library cover into Sanity. A book without one still saves. */
  const saveCover = async (cover: unknown): Promise<string | undefined> => {
    if (!Number.isInteger(cover) || (cover as number) <= 0) return bad('cover');
    try {
      const response = await deps.fetch(`https://covers.openlibrary.org/b/id/${cover}-L.jpg?default=false`, {
        signal: AbortSignal.timeout(12_000),
      });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !type.startsWith('image/')) return undefined;
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength < 1000 || bytes.byteLength > MAX_COVER) return undefined;
      const saved = await sanity(`/assets/images/${deps.dataset}?filename=openlibrary-${cover}.jpg`, {
        method: 'POST', body: bytes, headers: { 'content-type': type },
      });
      const id = (saved.document as Fields | undefined)?._id;
      return typeof id === 'string' && ASSET.test(id) ? id : undefined;
    } catch {
      console.error('Could not save a cover');
      return undefined;
    }
  };

  /**
   * One transaction for the whole publish, so the site never builds from half of
   * it. Each change names the revision it was made against: if the book has
   * changed since, Sanity refuses the lot with a 409.
   */
  const publish = async (body: Fields): Promise<Response> => {
    const changes = list(body.change, 'change').map((item) => {
      const value = object(item, 'change');
      return { id: bookId(value.id), rev: text(value.rev, 'rev', 64, true), set: edits(value.set) };
    });
    const removals = list(body.remove, 'remove').map((item) => {
      const value = object(item, 'remove');
      return { id: bookId(value.id), rev: text(value.rev, 'rev', 64, true) };
    });
    const additions = list(body.add, 'add').map((item) => {
      const value = object(item, 'add');
      const link = text(value.link ?? '', 'link', 500);
      if (link && !/^https?:\/\//.test(link)) bad('link');
      const asset = value.asset == null ? undefined : text(value.asset, 'asset', 120, true);
      if (asset && !ASSET.test(asset)) bad('asset');
      return {
        id: bookId(value.id), cover: value.cover ?? undefined, asset,
        fields: {
          title: text(value.title, 'title', 200, true),
          author: text(value.author, 'author', 200, true),
          status: status(value.status),
          order: order(value.order),
          note: text(value.note ?? '', 'note', 5000),
          ...(link ? { link } : {}),
          ...(value.sharedNote ? { sharedNote: text(value.sharedNote, 'sharedNote', 80) } : {}),
        },
      };
    });
    if (changes.length + removals.length + additions.length === 0) bad('change');

    const ids = new Set([...changes, ...removals].map((item) => item.id));
    if (ids.size > 0) {
      // The type check keeps this endpoint to books, whatever id it is sent.
      const known = new Set((await books()).map((book) => book.id));
      for (const id of ids) if (!known.has(id)) throw new Refused(409, 'changed_elsewhere');
    }

    const mutations: Fields[] = [];
    for (const { id, rev, set } of changes) mutations.push({ patch: { id, ifRevisionID: rev, set } });
    for (const { id, rev } of removals) {
      // A patch that changes nothing but the revision check, then the delete.
      mutations.push({ patch: { id, ifRevisionID: rev, setIfMissing: { _type: 'book' } } }, { delete: { id } });
    }
    for (const { id, cover, asset, fields } of additions) {
      const ref = asset ?? (cover === undefined ? undefined : await saveCover(cover));
      mutations.push({ create: { _id: id, _type: 'book', ...fields, ...(ref ? { coverImage: image(ref) } : {}) } });
    }
    await sanity(`/data/mutate/${deps.dataset}?visibility=sync`, { method: 'POST', body: JSON.stringify({ mutations }) });
    return json(200, { ok: true, at: deps.now(), books: await books() });
  };

  const servePage = (): Response => {
    const nonce = randomBytes(16).toString('base64');
    return new Response(deps.page.replaceAll('__NONCE__', nonce), {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'strict-transport-security': 'max-age=31536000; includeSubDomains',
        'content-security-policy': [
          "default-src 'none'", `script-src 'nonce-${nonce}'`, `style-src 'nonce-${nonce}'`,
          "font-src 'self'", "connect-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
          // Open Library redirects its covers to archive.org.
          "img-src 'self' https://cdn.sanity.io https://covers.openlibrary.org https://archive.org https://*.archive.org",
        ].join('; '),
      },
    });
  };

  const route = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const call = `${request.method} ${url.pathname}`;
    if (call === 'GET /edit' || call === 'HEAD /edit') return servePage();
    if (call === 'GET /edit/geist.woff2') {
      return new Response(deps.font as BodyInit, {
        headers: { 'content-type': 'font/woff2', 'cache-control': 'private, max-age=31536000, immutable' },
      });
    }

    // Browsers always send Origin with a POST, so a missing one is refused too.
    if (request.method === 'POST' && request.headers.get('origin') !== deps.origin) throw new Refused(400, 'wrong_origin');
    const password = await deps.password();
    if (!password || password.length < 20) throw new Refused(503, 'no_password');

    if (call === 'POST /edit/api/login') {
      const body = await readBody(request);
      if (typeof body.password !== 'string' || !same(body.password.trim(), password)) throw new Refused(401, 'wrong_password');
      const expires = String(deps.now() + SESSION_SECONDS * 1000);
      return json(200, { ok: true }, { 'set-cookie': cookie(`${expires}.${sign(password, expires)}`, SESSION_SECONDS) });
    }
    if (call === 'POST /edit/api/logout') return json(200, { ok: true }, { 'set-cookie': cookie('', 0) });

    if (!signedIn(request, password, deps.now())) throw new Refused(401, 'signed_out');
    if (call === 'GET /edit/api/books') return json(200, { books: await books() });
    if (call === 'GET /edit/api/search') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
      return json(200, { results: q.length < 2 ? [] : await search(q) });
    }
    if (call === 'POST /edit/api/publish') return publish(await readBody(request));
    throw new Refused(400, 'unknown_route');
  };

  return async (request) => {
    try {
      return await route(request);
    } catch (error) {
      if (error instanceof Refused) return json(error.status, { error: error.code });
      console.error('The editor failed', error instanceof Error ? error.name : '');
      return json(500, { error: 'failed' });
    }
  };
}
