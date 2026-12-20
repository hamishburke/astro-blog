export type FeedView = 'all' | 'work' | 'writing';

export function readFeedFilter(url: URL, defaultType: FeedView = 'all'): FeedView {
  const type = url.searchParams.get('type');
  return type === 'work' || type === 'writing' || type === 'all' ? type : defaultType;
}

export function feedFilterUrl(url: URL, type: FeedView): string {
  const next = new URL(url);
  if (type === 'all') next.searchParams.delete('type');
  else next.searchParams.set('type', type);
  // Old topic-filter bookmarks now show the complete selected view.
  next.searchParams.delete('tag');
  return next.pathname + next.search + next.hash;
}

export function matchesFeedFilter(type: string, view: FeedView, linkedWriting = false): boolean {
  return view === 'all' ? type !== 'writing' || !linkedWriting : type === view;
}

export function initFeedFilter(): void {
  const feed = document.getElementById('feed-index');
  if (!feed) return;
  const controls = feed.querySelector<HTMLElement>('[data-feed-controls]');
  const views = [...feed.querySelectorAll<HTMLButtonElement>('[data-feed-view]')];
  if (!controls || !views.length) return;
  const entries = [...feed.querySelectorAll<HTMLElement>('[data-feed-entry]')];
  const years = [...feed.querySelectorAll<HTMLElement>('[data-feed-year]')];
  const empty = feed.querySelector<HTMLElement>('[data-feed-empty]');
  const menu = feed.querySelector<HTMLDetailsElement>('.views');
  const currentView = menu?.querySelector<HTMLElement>('[data-current-view]');
  const close = () => {
    if (!menu?.open) return;
    menu.open = false;
    menu.querySelector('summary')?.focus({ preventScroll: true });
  };
  menu?.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  if (menu) document.addEventListener('click', event => {
    if (!menu.contains(event.target as Node)) menu.open = false;
  });
  const search = feed.querySelector<HTMLInputElement>('[data-search]');
  const count = feed.querySelector<HTMLOutputElement>('[data-count]');
  const index = entries.map(entry => ({
    entry, text: entry.textContent?.toLowerCase().replace(/\s+/g, ' ') ?? '',
  }));
  const readSearch = () => {
    if (search) search.value = new URL(window.location.href).searchParams.get('q') ?? '';
  };
  readSearch();
  const defaultType = feed.dataset.defaultType === 'writing' ? 'writing' : 'all';
  const readState = (): FeedView => {
    const url = new URL(window.location.href);
    return readFeedFilter(url, url.pathname === '/writing' ? defaultType : 'all');
  };
  let state = readState();

  const apply = (push: boolean): void => {
    for (const view of views) {
      if (currentView && view.dataset.feedView === state) currentView.textContent = view.textContent;
      view.setAttribute('aria-pressed', String(view.dataset.feedView === state));
    }
    let visible = 0;
    const query = search?.value.trim() ?? '';
    const words = query.toLowerCase().split(/\s+/);
    const matches = index.filter(({ text }) => words.every(word => text.includes(word)));
    const urls = new Set(matches.map(({ entry }) => entry.dataset.entryUrl));
    const hits = new Set(matches.map(({ entry }) => entry));
    for (const { entry } of index) {
      // An excerpt can match even when its parent project doesn't. In that
      // case expose the matching article directly in the combined view.
      const owner = entry.dataset.associatedWork;
      const grouped = !!owner && (!query || urls.has(owner));
      const show = matchesFeedFilter(entry.dataset.feedType ?? '', state, grouped)
        && hits.has(entry);
      entry.hidden = !show;
      if (show) visible += 1;
    }
    for (const year of years) {
      year.hidden = !year.querySelector('[data-feed-entry]:not([hidden])');
    }
    if (empty) empty.hidden = visible > 0;
    if (count) count.value = String(visible);
    const current = new URL(window.location.href);
    // Keep the local writing fallback consistent with its Netlify redirect.
    current.pathname = '/work';
    if (query) current.searchParams.set('q', query);
    else current.searchParams.delete('q');
    const next = feedFilterUrl(current, state);
    if (push) history.pushState(null, '', next);
    else history.replaceState(null, '', next);
  };

  for (const view of views) view.addEventListener('click', () => {
    const type = view.dataset.feedView;
    if (type !== 'all' && type !== 'work' && type !== 'writing') return;
    close();
    if (state === type) return;
    state = type;
    apply(true);
  });
  search?.addEventListener('input', () => apply(false));
  window.addEventListener('popstate', () => {
    readSearch();
    state = readState();
    apply(false);
  });
  apply(false);
  controls.hidden = false;
}
