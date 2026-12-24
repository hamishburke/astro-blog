import { initVideoTeaser } from './videoTeaser';

/** Start with linked headings and full stories for crawlers and no-script readers. */
export function initGallery(): void {
  const gallery = document.querySelector<HTMLElement>('[data-gallery]');
  if (!gallery) return;
  const items = [...gallery.querySelectorAll<HTMLElement>('.feature')].map((item) => {
    const link = item.querySelector('h2 a')!;
    const panel = item.querySelector<HTMLElement>('.preview')!;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'project-switch';
    button.textContent = link.textContent;
    button.setAttribute('aria-controls', panel.id);
    link.replaceWith(button);
    initVideoTeaser(item);
    return { item, panel, button };
  });

  function select(index: number): void {
    items.forEach(({ item, panel, button }, i) => {
      const active = i === index;
      item.toggleAttribute('data-active', active);
      button.setAttribute('aria-expanded', String(active));
      button.setAttribute('aria-disabled', String(active));
      panel.hidden = !active;
    });
  }

  items.forEach(({ button }, index) => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-expanded') === 'true') return;
      select(index);
      // Closing a tall preview above this button can move it off screen.
      if (matchMedia('(max-width: 59.999rem)').matches) button.scrollIntoView({ block: 'start' });
    });
  });
  select(0);
  gallery.dataset.ready = '';
}
