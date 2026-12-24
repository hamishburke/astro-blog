# Approved copy

Approved by Hamish on 24 December 2026, to be published in Sanity straight after the redesign goes live. Clean mode, reflective prose and short interface labels.

These are Sanity edits only. The original wording below comes from the published documents read on 21 December 2026. Keep existing keys, links, marks and images unless explicitly listed. The archive uses the existing academic section, so the old CV hero and SEO fields below are for consistency in Studio.

## About

- `aboutPage.heading` (portrait caption)
  - Before · Web developer at Alphero, in Wellington.
  - After · Wellington, New Zealand
- `aboutPage.intro`
  - Before · I’m Hamish. I build software, and most of what’s on this site started with me wanting to find out how something worked, then building it on my own time. A lot of it comes back to the same two questions, who is allowed to reach a system, and what it does when part of it goes away.
  - After · I live in Wellington and work at Alphero, where I build the bits of websites people actually see and a fair bit of what sits behind them.
- `aboutPage.largeCopy`, first paragraph
  - Before · I work at Alphero as a web developer. Mostly that means building other people’s products, from the front end down through the services behind it. The projects here are things I’ve built outside that job, and they look scattered, though most of them come back to the same thing, a system somebody else can reach, and what it does when a part of it fails.
  - After · Most of what’s here I’ve made in my own time. I saw the little robots sitting at their desks in AI Office and ended up building a small city of my own, so I could see which of my Claude Code sessions needed me.
- `aboutPage.background.heading`
  - Before · A master’s, then a job.
  - After · Spotting faults in the power grid
- `aboutPage.background.links[cv].label`
  - Before · View CV
  - After · Academic CV
- `aboutPage.background.links[work].label`
  - Before · What I’ve built
  - After · Index
- `aboutPage.seo.description`
  - Before · Hamish Burke is a web developer at Alphero in Wellington, New Zealand, with a master’s in computer science from Victoria University of Wellington.
  - After · Hamish Burke builds software at Alphero in Wellington and did his master’s at Victoria University of Wellington, looking at faults in the power grid.
- `homePage.seo.description`
  - Before · Hamish Burke is a developer in Wellington, New Zealand, who builds systems and then tests what happens when they fail.
  - After · Software I’ve built in Wellington, including a little city for my Claude Code sessions and a way for a few friends to use my GPU.

## Index

- `workIndexPage.combined.hero.headlineLines[0]`, `combined.navigationLabel` and `combined.seo.title`
  - Before · Work & Writing
  - After · Index
- `workIndexPage.combined.indexLabel` and `combined.searchLabel`
  - Before · Both unset
  - After · Index and Search respectively, matching the functional defaults
- `workIndexPage.combined.seo.description`
  - Before · Projects and writing by Hamish Burke, a software developer in Wellington, New Zealand.
  - After · Things I’ve made and written about, from sharing my GPU with friends to seeing how long it’d take to get my Raspberry Pi running again.
- `workIndexPage.seo.description`
  - Before · Independent projects, client sites and research by Hamish Burke, a web developer in Wellington, New Zealand.
  - After · Websites I’ve built for other people, software I wanted to use myself and the research I did for my master’s in Wellington.
- `workIndexPage.combined.emptyMessage`
  - Before · Nothing matches these filters. Try another tag, or show everything.
  - After · Nothing came up for that search.
- `homePage.readingText`
  - Before · A shelf of what I’ve read and what I’m on now, with a note under each about how I came to it.
  - After · I’ve started writing down how I came to read some of these books, though in a few cases I’ve written more about why I stopped.

## Academic CV

- `cvPage.hero.headlineLines`
  - Before · Software engineer. / Wellington, NZ.
  - After · Academic CV
- `cvPage.hero.intro`
  - Before · I’m a web developer at Alphero, and I take on a small number of independent projects alongside it.
  - After · I wrote this when I was still doing my master’s, so if you’re wanting to see what I’ve been doing since then, I’d have a look at LinkedIn.
- `cvPage.seo.title`
  - Before · CV · Hamish Burke
  - After · Academic CV
- `cvPage.seo.description`
  - Before · Current professional summary and academic CV for Hamish Burke, a software engineer in Wellington, New Zealand.
  - After · The CV I wrote while I was doing my master’s in computer science at Victoria University of Wellington, before I started at Alphero.
- `cvPage.facts[Current role].label` and `.value`
  - Before · Current role / Junior Web Developer · Alphero
  - After · Currently at / Alphero

Keep the existing PDF, the note explaining its age, and the link to the report. There is no current CV. The degree is Master of Computer Science. The only "MSc" wording is inside the archived PDF, which stays as it is, so no Sanity field changes.

## Contact

- `contactPage.hero.headlineLines[0]`
  - Before · Say hello.
  - After · Get in touch
- `contactPage.channels[github].link.label`
  - Before · Hamish Burke
  - After · hamishburke
- `contactPage.channels[linkedin].link.label`
  - Before · Hamish Burke
  - After · Hamish Burke on LinkedIn
- `contactPage.channels[github].note`
  - Before · Most of the projects on the work page have their code on GitHub.
  - After · I’ve put the code for most of what I’ve made up here.
- `siteSettings.contactBand.form.button`
  - Before · Send my email
  - After · Email me

The page uses the existing email note once and leaves the repeated hero introduction out. The form only requests a callback. The email address still opens a message.

## Projects

Identify work stories by slug. Body headings refer to the corresponding Portable Text heading block, with the original text as its selector. Changing these headings will also change the generated fragment IDs. Retain the old IDs as aliases before publishing if they have inbound links.

- `home-lab.body`
  - Before · One Raspberry Pi, real responsibilities
  - After · What I ran on the Pi
  - Before · Compose, not Kubernetes
  - After · Fitting the containers into 8GB
  - Before · I actually ran the restore
  - After · Getting everything back in an hour and 45 minutes
- `gpu-share.introduction`
  - Before · My desktop GPU sits idle most of the day. I built a way for friends to share it for local AI and rendering, with the limits of a home machine visible.
  - After · Got into this as my GPU sat there doing very little most of the day, and a few friends could use it for running models and rendering things in Blender. When I split the backend in two I left a reference to the old service in the installer, so that bit’s broken.
- `gpu-share.body`
  - Before · More than a model proxy
  - After · Inviting people to use my GPU
  - Before · Two services, one trust boundary
  - After · Which requests get through to my PC
- `gpu-share.cover.figure.title`
  - Before · Two services, one trust boundary
  - After · What still works when my PC is off
- `sprint-coach.body`
  - Before · Handover was part of the work
  - After · Nathan’s domain and email

Confirmed: the installer still fails, so the explanation stays. The sign-in page is no longer used, so the `Visit site` link (`l0`, https://gpu-share.vercel.app/login) is not relabelled. Removing that link is a separate decision.

## Reading

- `readingPage.headline`
  - Before · Books.
  - After · Books
- Book `book-sophies-world-eb80cd21`, `title`
  - Before · sophie's world
  - After · Sophie’s World
- Same book, `coverImage`
  - Before · Plain dark green cover
  - After · A photo of the front of your copy, if available. Keep the current asset until then.
- Book `book-the-timeless-way-of-building-b6845a54`, `title`
  - Before · The timeless way of building
  - After · The Timeless Way of Building
- Books The House in the Cerulean Sea and Somewhere Beyond the Sea, `author`
  - Before · T.J Klune
  - After · T.J. Klune
- Book `10e30fb5-70c1-4b93-a1d2-a00519bd9a62`, `title`
  - Before · Twilight of the idols
  - After · Twilight of the Idols
- Same book, `status`
  - Before · to-read
  - After · stopped, only if you still consider it put down. The note says you intend to come back after reading Nietzsche’s earlier work, so Next may be deliberate.

## Dates to check

The Home Lab report has a publication date of 21 August 2025 in Sanity. The PDF shows 2 February 2026 and a last update of 3 September 2025. Are these dates for different editions? No date change proposed until confirmed.
