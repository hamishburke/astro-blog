## GPT-6.3 Astra — 2026-12-15

### Baselines → after

- Local production build including Astro check: 15.73s → 13.17s (single runs, warm cache varies); 113 Markdown twins throughout. Tests 206 → 207 passing, none skipped. Baseline knip clean.
- Baseline `dist/_astro/*.js`: 462,246 bytes raw across routes, not per visit. Desktop home Lighthouse accessibility, best practices, SEO and agentic browsing all 100. Buffered local LCP 3036ms; two layout shifts totalling 0.0223. Not field metrics.
- Compared preview screenshots inline (1366x850 home, 390x844 work); Chrome denied file output to the designated external directory.

### Changed

- Share enhanced form delivery handling and require `{ok:true}` before dropping visitor input. A fallback HTML page is not a receipt. Clear stale recommendation limit feedback on edit (733430b).
- Close mobile navigation on outside focus without stealing it. Verified menu link to All at 390px, including screenshots; 208 tests pass (f149976).
- Defer both homepage clips until playback. At 1366x850 initial teaser requests fell from four to one (two MP4s to zero, two WebPs to one; poster transfers 97,832 to 70,738 bytes). Scrolling played The City while the other video remained unloaded (b4ab236).
- Compare publication instants instead of ISO strings across writing, fallback related links and the combined feed. Covered a UTC+13 date boundary; 209 tests pass (c62603d).
- Offer 400px work covers, preserving small originals. Chrome selected them for the first three 348px-wide cards at 390px DPR 1. CDN payloads with AVIF/WebP accepted: 73,041 → 41,844 bytes; gzipped work HTML 30,836 → 31,114 bytes (f1a4061).

### Considered and rejected

- Keep native form posts and the static shell. A framework or new state library would not improve either path.

### Left for next pass

- Check notification delivery on an authorised preview. This pass uses mock responses only.

### Needs a decision

- Align pnpm 12 overrides with CI's pnpm 10 before changing installation policy. No dependency, deployment, dataset, copy or URL changes here.

### Opinions

- Prospective collaborators need to scan work and reach Hamish; readers need writing and recommendations. Preserve the chronological feed and native fallbacks.
- Static delivery and bounded server handlers are good defaults. Keep response checks shared so both forms fail consistently.
- The typography works at both widths. A disclosure over the text should leave as soon as keyboard focus does.
- Measure the homepage's offscreen media separately from the hero reveal. A perfect accessibility audit doesn't measure either cost.
