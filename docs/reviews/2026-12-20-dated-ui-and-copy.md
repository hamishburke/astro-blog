# Review: dated UI, trends and cringe copy

Reviewed 20 December 2026 against commit `720bd0a`, using a fresh build with that
day's Sanity content. Nothing has been fixed yet.

**How it was checked:** read the templates, styles, client scripts and built copy,
then looked at screenshots of home, work, writing, a case study, a post, reading,
about, contact and CV at 1440px, and home at 390px. Each page was viewed in one
theme only. Other pages on mobile were not reviewed. Ranking is by judgement, not
a scoring tool.

**Overall:** the base is sound: one accent colour, real screenshots, no gradients,
glass or em dashes. The problems are scroll tricks, repeated buttons, headings that
sound AI-written, and out-of-date pages.

"Code" means a change in this repo. "Sanity" means a content edit, which needs
Hamish's approval before it is written to production.

## Fix first

- [ ] **1. The homepage intro is hidden until the visitor acts.** (Code)
  After the logo animation only the name shows. The intro and About link wait for a
  scroll, click, touch or key press. Show them straight away.
  `src/client/heroReveal.ts`, `src/pages/index.astro`
- [ ] **2. The site takes over mouse-wheel scrolling.** (Code)
  The homepage holds the first downward wheel scroll for 400ms. Every page also
  replaces coarse wheel steps with its own 140ms easing; trackpad-style input and
  reduced motion are left alone. Delete both.
  `src/client/heroReveal.ts`, `src/client/wheelScroll.ts`, `src/client/shell.ts`,
  and their tests
- [ ] **3. The CV page has no current CV.** (Sanity, plus a new PDF)
  It offers LinkedIn and an academic PDF from before Alphero that lists the degree
  as in progress. Needs a current CV from Hamish.
- [ ] **4. The job title varies.** (Sanity and code)
  "Software engineer" and "Junior Web Developer" on `/cv`, "Web developer" on
  `/about`, "software developer" in `src/site/config.ts`. Pick one.
- [ ] **5. GPUShare advertises something broken.** (Sanity)
  One heading is "The installer is currently broken", and "Visit site" links to a
  login page. Fix the installer or reframe the page as a past project.

## Dated or trendy UI

- [ ] **6. `/work` is about 36 desktop screens long.** (Code)
  All 47 projects get the same large card. Keep about eight large and list the rest
  compactly by date. `src/components/FeedList.astro`, `src/components/WorkCard.astro`
- [ ] **7. An orange button hangs off every project image.** (Code)
  The title and image already link to the same page.
  `src/components/WorkCard.astro`, `src/pages/index.astro`
- [ ] **8. The project order looks random.** (Code)
  Dates are prominent but a hidden value score sets the order: Nov 2025, Sep 2026,
  Jun 2026, Nov 2026. Sort the compact list by date, or play the dates down.
  `src/content/ranking.ts`
- [ ] **9. Small uppercase labels are everywhere.** (Code)
  Nav, "Background", "Document archive", "Office floor", "Related" and more. On
  `/writing` every item is tagged "Writing", even with that filter on.
  `src/components/EntryList.astro`, `src/components/Header.astro`, others
- [ ] **10. The letters in the homepage name bounce on hover.** (Code)
  This sits on top of the logo animation. `src/pages/index.astro`
- [ ] **11. Styling is inconsistent.** (Code)
  Buttons are pills, but the AI answer demo uses square monospace ones. Case studies
  have three left edges: header, cover and body text.
  `src/components/StreamReveal.astro`, `src/pages/work/[slug].astro`
- [ ] **12. Post section headings are nearly as big as the title.** (Code)
  At most 48px against 64px, each with an underline. `src/styles/prose.css`

## Cringe copy

- [ ] **13. Some headings sound AI-written.** (Sanity)
  - Home Lab: "Compose, not Kubernetes", "One Raspberry Pi, real responsibilities",
    "I actually ran the restore"
  - GPUShare: "Two services, one trust boundary", "More than a model proxy"
  - Sprint Coach: "Handover was part of the work"
- [ ] **14. Short titles with full stops.** (Sanity)
  "Books.", "Say hello." and "A master's, then a job."
- [ ] **15. About makes the same point twice.** (Sanity)
  Consecutive paragraphs both say the projects come down to who can reach a system
  and what happens when part of it fails.
- [ ] **16. `@Slaymishh` is in the link-preview data on every page.** (Code)
  It sits next to the professional bio. Remove or replace it. `src/site/config.ts`
- [ ] **17. Contact repeats itself.** (Sanity and code)
  It says twice that email is best, has two links both called "Hamish Burke", and
  its form asks only for an email address, with no message box.
- [ ] **18. The reading list needs a tidy.** (Sanity)
  "sophie's world" is lowercase with a blank-looking cover, "T.J Klune" is missing a
  full stop, and Twilight of the Idols is under "Next" though the note says it was
  put down.

## Suggested order

1. **Code only, mostly deletion:** 1, 2, 7, 10 and the "Writing" tags in 9.
2. **Work page:** 6 and 8 together.
3. **Copy:** 3, 4, 5 and 13 to 18, drafted with `hamish-voice` for approval.
4. **Polish:** 11, 12 and the rest of 9.

## Open decisions

- Keep the logo animation once the intro shows immediately, or remove it too?
- Which job title to use everywhere?
- Which projects stay large on `/work`?
- Fix GPUShare's installer, or present it as a past project?
