/**
 * Projects (work stories) and the About page: what the editor shows of them,
 * and the Sanity mutations a publish makes from its edits.
 *
 * The rules here are the ones `src/content/validate.ts` enforces at build
 * time, checked before writing, so a phone edit can never fail a deploy.
 */
import { WORK_KINDS } from '../../../src/content/work';
import { asset, bad, image, KEY, list, object, Refused, text, type Fields } from './check';

const KINDS: readonly string[] = WORK_KINDS.map((kind) => kind.value);
const STYLES = ['normal', 'h2', 'h3'];

/** Each editable field of a project, with Studio's limit. */
export const WORK_FIELDS = { title: 80, descriptor: 60, summary: 180, introduction: 320, role: 180, result: 280 } as const;
type WorkField = keyof typeof WORK_FIELDS;

export const WORK_QUERY = `*[_type == "workStory" && !(_id in path("drafts.**"))] | order(order asc){
  "id": _id, "rev": _rev, title, descriptor, kind, order, summary, introduction, role, result,
  "link": introductionLink.text, "cover": cover.image.asset->url, "coverAlt": cover.alt, body,
  "photos": evidence[]{ "key": _key, "asset": image.asset._ref, "url": image.asset->url, alt, label, heading, caption },
  "draft": defined(*[_id == "drafts." + ^._id][0]._id)
}`;

export const ABOUT_QUERY = `*[_id == "aboutPage"][0]{
  "id": _id, "rev": _rev, heading, intro, "body": largeCopy,
  "projects": projects[]{ "key": _key, heading, body },
  "background": background{ heading, paragraphs },
  "draft": defined(*[_id == "drafts.aboutPage"][0]._id)
}`;

// ------------------------------------------------------------------- reading

interface Span { _type?: string; text?: unknown; marks?: unknown[] }
interface Block { _type?: string; _key?: string; style?: string; listItem?: unknown; markDefs?: unknown[]; children?: Span[] }

/**
 * Rich text as the page edits it. A block with links, emphasis, a list or an
 * image is locked: the page shows it, and keeps it exactly as it is.
 */
export function toBlocks(body: unknown): { key: string; style: string; text: string; locked: boolean }[] {
  return (Array.isArray(body) ? (body as Block[]) : []).map((block) => {
    const children = Array.isArray(block.children) ? block.children : [];
    const plain = block._type === 'block' && STYLES.includes(block.style ?? 'normal') && !block.listItem
      && !block.markDefs?.length && children.every((span) => span._type === 'span' && !span.marks?.length);
    return {
      key: String(block._key ?? ''),
      style: block._type === 'block' ? block.style ?? 'normal' : block._type ?? 'other',
      text: children.map((span) => (typeof span.text === 'string' ? span.text : '')).join(''),
      locked: !plain,
    };
  });
}

const clean = (value: unknown) => (typeof value === 'string' ? value : '');

export function toWork(doc: Fields) {
  const { body, photos, ...rest } = doc;
  return {
    ...rest,
    link: clean(doc.link),
    cover: clean(doc.cover),
    coverAlt: clean(doc.coverAlt),
    draft: Boolean(doc.draft),
    blocks: toBlocks(body),
    photos: (Array.isArray(photos) ? (photos as Fields[]) : []).map((photo) => ({
      key: clean(photo.key), asset: clean(photo.asset), url: clean(photo.url), alt: clean(photo.alt),
      label: clean(photo.label), heading: clean(photo.heading), caption: clean(photo.caption),
    })),
  };
}

export function toAbout(doc: Fields | null) {
  if (!doc) return null;
  const background = (doc.background ?? {}) as Fields;
  return {
    id: doc.id, rev: doc.rev, heading: clean(doc.heading), intro: clean(doc.intro), draft: Boolean(doc.draft),
    blocks: toBlocks(doc.body),
    projects: (Array.isArray(doc.projects) ? (doc.projects as Fields[]) : []).map((project) => ({
      key: clean(project.key), heading: clean(project.heading), body: clean(project.body),
    })),
    background: {
      heading: clean(background.heading),
      paragraphs: (Array.isArray(background.paragraphs) ? background.paragraphs : []).map(clean),
    },
  };
}

// ------------------------------------------------------------------- writing

/** Rebuilds rich text: `{key, keep: true}` keeps a block as it is, `{key, style, text}` writes one. */
function fromBlocks(input: unknown, current: unknown, field: string): Fields[] {
  const existing = new Map((Array.isArray(current) ? (current as Block[]) : []).map((block) => [block._key, block]));
  const locked = new Set(toBlocks(current).filter((block) => block.locked).map((block) => block.key));
  const seen = new Set<string>();
  return list(input, field).map((item) => {
    const value = object(item, field);
    const key = text(value.key, field, 40, true);
    if (!KEY.test(key) || seen.has(key)) bad(field);
    seen.add(key);
    if (value.keep === true) {
      const block = existing.get(key);
      if (!block) throw new Refused(409, 'changed_elsewhere');
      return block as Fields;
    }
    if (locked.has(key)) bad(field);
    const style = STYLES.includes(value.style as string) ? (value.style as string) : bad(field);
    return {
      _type: 'block', _key: key, style, markDefs: [],
      children: [{ _type: 'span', _key: `${key}s`, text: text(value.text, field, style === 'normal' ? 3000 : 120, true), marks: [] }],
    };
  });
}

/** Rebuilds the photos: an existing photo keeps its image (and crop); a new one names an uploaded asset. */
function fromPhotos(input: unknown, current: unknown): Fields[] {
  const existing = new Map((Array.isArray(current) ? (current as Fields[]) : []).map((item) => [item._key, item]));
  const seen = new Set<string>();
  return list(input, 'photos', 30).map((entry) => {
    const value = object(entry, 'photos');
    const key = text(value.key, 'photos', 40, true);
    if (!KEY.test(key) || seen.has(key)) bad('photos');
    seen.add(key);
    const fields: Fields = { alt: text(value.alt, 'alt', 240, true) };
    for (const [name, max] of [['label', 40], ['heading', 80], ['caption', 240]] as const) {
      const given = text(value[name] ?? '', name, max);
      if (given) fields[name] = given;
    }
    if (value.asset == null) {
      const item = existing.get(key);
      if (!item) throw new Refused(409, 'changed_elsewhere');
      const { label: _l, heading: _h, caption: _c, alt: _a, ...kept } = item;
      return { ...kept, ...fields };
    }
    return { _type: 'evidenceItem', _key: key, image: image(asset(value.asset, 'photos')), ...fields };
  });
}

function workFields(set: Fields, required: boolean): Fields {
  const out: Fields = {};
  for (const [name, max] of Object.entries(WORK_FIELDS) as [WorkField, number][]) {
    if (required || name in set) out[name] = text(set[name], name, max, true);
  }
  if (required || 'kind' in set) out.kind = KINDS.includes(set.kind as string) ? set.kind : bad('kind');
  return out;
}

const slugify = (title: string) =>
  title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'project';

export interface WorkContext {
  /** The full current documents the edits name, by id. */
  readonly docs: Map<string, Fields>;
  /** Every project's order and slug, so new ones stay unique. */
  readonly all: { id: string; order: number; slug: string }[];
  readonly today: string;
}

/**
 * The mutations for the projects' edits. `first` moves a project to the top:
 * one below the lowest order, as the build refuses duplicate orders.
 */
export function workMutations(input: unknown, context: WorkContext): Fields[] {
  let lowest = Math.min(0, ...context.all.map((story) => story.order)) - 1;
  const slugs = new Set(context.all.map((story) => story.slug));
  const seen = new Set<string>();
  return list(input, 'work', 50).flatMap((entry): Fields[] => {
    const value = object(entry, 'work');
    const id = text(value.id, 'id', 100, true);
    if (!/^[A-Za-z0-9_-]+$/.test(id) || seen.has(id)) bad('id');
    seen.add(id);
    const set = object(value.set ?? {}, 'set');

    if (value.rev === undefined) {
      // A new project: everything the build needs, at once.
      if (!id.startsWith('workStory-') || context.docs.has(id)) bad('id');
      const fields = workFields(set, true);
      const cover = object(value.cover, 'cover');
      const body = fromBlocks(value.blocks, [], 'blocks');
      if (!body.length) bad('blocks');
      let slug = slugify(fields.title as string);
      for (let n = 2; slugs.has(slug); n++) slug = `${slugify(fields.title as string)}-${n}`;
      slugs.add(slug);
      const evidence = fromPhotos(value.photos, []);
      return [{
        create: {
          _id: id, _type: 'workStory', ...fields, slug: { _type: 'slug', current: slug },
          order: lowest--, date: context.today, body,
          cover: { kind: 'image', alt: text(cover.alt, 'coverAlt', 240, true), image: image(asset(cover.asset, 'cover')) },
          ...(evidence.length ? { evidence } : {}),
        },
      }];
    }

    const doc = context.docs.get(id);
    if (!doc || doc._type !== 'workStory') throw new Refused(409, 'changed_elsewhere');
    const patch: Fields = { ...workFields(set, false) };
    if (value.blocks !== undefined) {
      patch.body = fromBlocks(value.blocks, doc.body, 'blocks');
      if (!(patch.body as Fields[]).length) bad('blocks');
    }
    if (value.photos !== undefined) patch.evidence = fromPhotos(value.photos, doc.evidence);
    if (value.first === true) patch.order = lowest--;
    else if (value.order !== undefined) {
      // Undo puts a project back where it was, if no other project has taken that place.
      const order = Number.isInteger(value.order) && Math.abs(value.order as number) < 10_000 ? (value.order as number) : bad('order');
      if (context.all.some((story) => story.order === order && story.id !== id)) throw new Refused(409, 'changed_elsewhere');
      patch.order = order;
    }
    if (Object.keys(patch).length === 0) bad('set');
    // A linked phrase has to stay in the introduction, or the build fails.
    const phrase = (doc.introductionLink as Fields | undefined)?.text;
    const unset = typeof patch.introduction === 'string' && typeof phrase === 'string' && !patch.introduction.includes(phrase)
      ? ['introductionLink'] : undefined;
    return [{ patch: { id, ifRevisionID: text(value.rev, 'rev', 64, true), set: patch, ...(unset ? { unset } : {}) } }];
  });
}

/** The mutation for the About page's edits, or none. */
export function aboutMutations(input: unknown, doc: Fields | undefined): Fields[] {
  if (input === undefined || input === null) return [];
  const value = object(input, 'about');
  if (!doc || doc._type !== 'aboutPage') throw new Refused(409, 'changed_elsewhere');
  const set: Fields = {};
  const fields = object(value.set ?? {}, 'set');
  if ('heading' in fields) set.heading = text(fields.heading, 'heading', 80, true);
  if ('intro' in fields) set.intro = text(fields.intro, 'intro', 600, true);
  if (value.blocks !== undefined) set.largeCopy = fromBlocks(value.blocks, doc.largeCopy, 'blocks');
  const known = new Set((Array.isArray(doc.projects) ? (doc.projects as Fields[]) : []).map((project) => project._key));
  for (const entry of list(value.projects, 'projects', 10)) {
    const project = object(entry, 'projects');
    const key = text(project.key, 'projects', 40, true);
    if (!known.has(key)) throw new Refused(409, 'changed_elsewhere');
    if ('heading' in project) set[`projects[_key=="${key}"].heading`] = text(project.heading, 'heading', 80, true);
    if ('body' in project) set[`projects[_key=="${key}"].body`] = text(project.body, 'body', 600, true);
  }
  if (value.background !== undefined) {
    const background = object(value.background, 'background');
    if ('heading' in background) set['background.heading'] = text(background.heading, 'heading', 80, true);
    if ('paragraphs' in background) {
      const paragraphs = list(background.paragraphs, 'paragraphs', 20).map((paragraph) => text(paragraph, 'paragraphs', 3000, true));
      if (!paragraphs.length) bad('paragraphs');
      set['background.paragraphs'] = paragraphs;
    }
  }
  if (Object.keys(set).length === 0) bad('about');
  return [{ patch: { id: 'aboutPage', ifRevisionID: text(value.rev, 'rev', 64, true), set } }];
}
