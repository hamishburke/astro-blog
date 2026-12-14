import assert from 'node:assert/strict';
import test from 'node:test';
import { initNavigation } from '../src/client/navigation';

test('focus can traverse the mobile menu and dismiss it without returning to the summary', () => {
  const summary = { setAttribute() {}, focus: () => assert.fail('focus moved back') };
  const menu = Object.assign(new EventTarget(), { open: true, dataset: {}, querySelector: () => summary });
  const page = Object.assign(new EventTarget(), { querySelector: () => menu });
  Object.assign(globalThis, { document: page, window: { matchMedia: () => new EventTarget() } });
  try {
    initNavigation();
    page.dispatchEvent(Object.assign(new Event('focusin'), { composedPath: () => [summary, menu, page] }));
    assert.equal(menu.open, true);
    page.dispatchEvent(new Event('focusin'));
    assert.equal(menu.open, false);
  } finally {
    Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'window');
  }
});
