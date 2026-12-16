/**
 * Progressive enhancement for the book recommendation form on /reading.
 *
 * Without this module the browser posts the form encoded and follows the 303
 * to /reading/sent or /reading/failed. With it, the same validation happens over
 * fetch and the answer appears in place.
 *
 * Nothing the visitor is focused on is ever disabled: a disabled control drops
 * focus to the document. While a send is in flight the input is read-only and
 * the button is aria-disabled, and a second submit is ignored instead.
 */

import { submitForm } from './submitForm';

type State = 'idle' | 'empty' | 'sending' | 'error' | 'limited' | 'success';

export function initRecommendForm(): void {
  const form = document.getElementById('recommend') as HTMLFormElement | null;
  const input = document.getElementById('recommend-title') as HTMLInputElement | null;
  if (!form || !input) return;

  const button = document.getElementById('recommend-submit') as HTMLButtonElement | null;
  const announcer = form.querySelector<HTMLElement>('[data-recommend-announce]');

  // The browser's own "fill in this field" bubble would pre-empt the empty
  // message below. `required` stays in the markup for the no-script post.
  form.noValidate = true;

  const setState = (state: State): void => {
    form.dataset.state = state;
    const busy = state === 'sending';
    input.readOnly = busy;
    if (button) {
      if (busy) {
        button.setAttribute('aria-busy', 'true');
        button.setAttribute('aria-disabled', 'true');
      } else {
        button.removeAttribute('aria-busy');
        button.removeAttribute('aria-disabled');
      }
    }
    input.setAttribute('aria-invalid', state === 'empty' ? 'true' : 'false');
    if (announcer) {
      const message = form.querySelector<HTMLElement>(`[data-for="${state}"]`);
      announcer.textContent = message?.textContent?.trim() ?? '';
    }
  };

  // Typing again clears the last message, including the thank-you, so the
  // form is ready for another recommendation without a reload.
  input.addEventListener('input', () => {
    const state = form.dataset.state;
    if (state !== 'sending' && state !== 'idle') setState('idle');
  });

  // "Suggest one?" under an empty Reading now panel. Without script it is a
  // plain jump to the form; with it, the jump also puts the caret in the input.
  // The scroll is done here because a fragment jump to the non-focusable form
  // would move focus to the document and undo the focus call.
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-recommend-focus]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      history.pushState(null, '', link.hash);
      form.scrollIntoView({ block: 'start' });
      input.focus({ preventScroll: true });
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.dataset.state === 'sending') return;
    const title = input.value.replace(/\s+/g, ' ').trim();
    if (!title) {
      setState('empty');
      input.focus();
      return;
    }

    setState('sending');
    const result = await submitForm(form.action, { title });
    if (result === 'success') input.value = '';
    setState(result);
  });
}
