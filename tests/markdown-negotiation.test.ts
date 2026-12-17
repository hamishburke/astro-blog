/**
 * The two halves of Accept-header negotiation that can be checked without a
 * deploy: the HTML-to-markdown conversion the build writes, and the route-to-
 * twin mapping the page advertises. The CloudFront edge function that serves
 * the twin belongs to hosting-infra and is tested there.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { htmlToMarkdown } from '../src/content/htmlToMarkdown';
import { markdownTwin } from '../src/site/markdown';

const page = (body: string) => `<!doctype html><html><head><title>T</title></head><body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header><nav><a href="/work">Work</a></nav></header>
  <main id="main">${body}</main>
  <footer><p>Footer text</p></footer>
</body></html>`;

test('converts only the main element', () => {
  const markdown = htmlToMarkdown(page('<h1>Title</h1><p>Body text.</p>'));
  assert.equal(markdown, '# Title\n\nBody text.\n');
});

test('keeps headings, lists, links and code', () => {
  const markdown = htmlToMarkdown(
    page('<h2>Heading</h2><ul><li>One</li><li><a href="/about">Two</a></li></ul><pre><code>run()</code></pre>'),
  );
  assert.match(markdown, /^## Heading$/m);
  assert.match(markdown, /^- One$/m);
  assert.match(markdown, /\[Two\]\(\/about\)/);
  assert.match(markdown, /```\nrun\(\)\n```/);
});

test('drops scripts, styles, svg, forms and hidden nodes', () => {
  const markdown = htmlToMarkdown(
    page(
      '<p>Kept.</p><script>alert(1)</script><style>a{color:red}</style>' +
        '<svg><title>Icon</title></svg><form><button>Send</button></form>' +
        '<p hidden>Hidden</p><p aria-hidden="true">Decorative</p>',
    ),
  );
  assert.equal(markdown, 'Kept.\n');
});

test('falls back to the whole document when there is no main', () => {
  const markdown = htmlToMarkdown('<!doctype html><html><body><p>Loose.</p></body></html>');
  assert.equal(markdown, 'Loose.\n');
});

test('maps a route to the file the build wrote', () => {
  assert.equal(markdownTwin('/'), '/index.md');
  assert.equal(markdownTwin('/about'), '/about.md');
  assert.equal(markdownTwin('/posts/some-slug'), '/posts/some-slug.md');
  assert.equal(markdownTwin('/work/'), '/work.md');
});
