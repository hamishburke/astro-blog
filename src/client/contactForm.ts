import { submitForm } from './submitForm';

/** Native validation and a normal form post remain available without JavaScript. */
export function initContactForms(): void {
  document.querySelectorAll<HTMLFormElement>('[data-contact-form]').forEach((form) => {
    const input = form.querySelector<HTMLInputElement>('[name="email"]');
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const announcer = form.querySelector<HTMLElement>('[data-contact-announce]');
    if (!input || !button) return;
    const setState = (state: string): void => {
      form.dataset.state = state;
      const busy = state === 'sending';
      input.readOnly = busy;
      button.setAttribute('aria-disabled', String(busy));
      button.setAttribute('aria-busy', String(busy));
      if (announcer) announcer.textContent = form.querySelector(`[data-for="${state}"]`)?.textContent ?? '';
    };
    input.addEventListener('input', () => {
      if (form.dataset.state !== 'sending') setState('idle');
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.dataset.state === 'sending') return;
      setState('sending');
      const result = await submitForm(form.action, Object.fromEntries(new FormData(form)));
      if (result === 'success') input.value = '';
      setState(result);
    });
  });
}
