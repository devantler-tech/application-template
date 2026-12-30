# Website starter

A website in Danish and English, built to finished files. It has a front page, a contact page and a
page about privacy. Every text you must write yourself says `Pladsholder` or `Placeholder`.

## See it

You need the Node version in `.node-version`.

```sh
npm ci
npm run dev
```

Already have a website? [Move its text, photos and old addresses](MOVE.md) with `npm run move`.

## What to replace first

1. **The company and the address of the site:** `src/lib/site.ts`. It also holds the title, the
   description and the address of each page in both languages.
2. **The texts:** `src/lib/pages/`. Each file holds one page in both languages.
3. **The privacy page:** say what you really keep, why, for how long and who else sees it. If you add a
   form, statistics, a video or a map, change the page in the same pull request.
4. **The look:** `src/app.css` and `static/favicon.svg`.
5. **The picture shown when somebody shares a link:** `npm run share` makes it from the name, the first photo, the
   heading and the colours of the front page. It is `static/share.jpg`. Name it in `shareImage` in `src/lib/site.ts`,
   and delete `static/pladsholder.png`. A PNG or JPEG of your own works too, at 1200 by 630 pixels.
6. **The draft switch:** set `draft` to `false` in `src/lib/site.ts` when the site is finished. Until
   then, search engines are asked to stay away. After that, the tests fail on every placeholder left.

A finished site that search engines should leave out, such as an example, also sets `searchable` to `false`
there. Its pages then ask not to be shown in search results.

Once the site is live, use `npm run register` to [register it with Google and Bing](REGISTER.md).

**In Danish only:** take `'en'` out of `languages` in `src/lib/site.ts`. The English pages, the links to them and their
place in the sitemap are then gone, and posts and opening hours need no English text. The English texts that are left
in the files are never published. The site is a finished one-language site without deleting them.

For news, see [the news section](NEWS.md), and for opening hours, see [their page](HOURS.md).

To add another page, give it a name and texts in
`src/lib/site.ts`, write it in `src/lib/pages/`, and add it
to `contents` in `src/routes/[...path]/+page.svelte`. The menu, the sitemap and the tests follow. The privacy page is
the only one that stands at the bottom of every page instead of in the menu.

## Look at every page

```sh
npm exec -- playwright install chromium
npm run look
```

Then open `look/index.html`. It shows every page on a phone and on a computer, and the one for an unknown address.
A page that isn't there, or that misses a file, is named in the terminal. The pictures are for you: they are not
part of the website, and Git leaves them out.

## Hand it over

A customer who takes care of the hosting gets one zip file with the finished website and its code. Set
`siteUrl` to the customer's own address first.

```sh
npm run build && npm run test:browser
cp build/404/index.html build/404.html
git archive --output website.zip HEAD && zip -qr website.zip build
```

Send it together with the text of [Put the website online](PUT-ONLINE.md), which is for somebody who has never
seen the code. A site with a contact form can't be handed over as files alone, so use `svelte-site` for a
customer who wants to host it.

## What CI checks

| Check | Fails when | Where to change the limit |
|---|---|---|
| `npm run build` | A link inside the site leads nowhere | |
| `npm test` | Two pages share an address or a title, or a text is too long for a search result. Also when a post or the opening hours can't be right | `src/lib/site.test.ts` |
| `npm run test:browser` | A page breaks an accessibility rule, scrolls sideways, loads more than 300 kB or 15 files, shows its main content later than 2.5 seconds on a slow phone, sets a cookie or uses an outside service. Also when a page has no title, text or picture for sharing, or the picture has the wrong size | `limits` in `e2e/site.spec.ts` |

Run the browser tests on your own machine with `npm exec -- playwright install chromium`, then
`npm run build` and `npm run test:browser`. Links to other websites are not checked, because their
errors would stop your release.

## Later changes

- **A page that needs JavaScript:** set `csr = true` in a `+page.ts` for that page, and allow its scripts
  in the `Content-Security-Policy` in `nginx.conf`.
- **Fonts and pictures:** keep them in `static/` or import them, so that nothing comes from an outside
  service. The security headers block the rest.

## Prepare a photo

Install the browser once with `npm exec -- playwright install chromium`. From the site directory, run:

```sh
npm run photo -- ./front-room.jpg front-room
```

Use the resulting `/front-room.webp` on your page. The command keeps each photo within 200 kB,
preserves its proportions and removes camera and location metadata. JPEG, PNG and WebP files work.
Choose a new name if a file with that name already exists. The original photo stays where it is.
