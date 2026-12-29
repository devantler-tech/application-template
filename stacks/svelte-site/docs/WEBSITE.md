# Website starter

A website in Danish and English, built to finished files. It has a front page, a contact page and a
page about privacy. Every text you must write yourself says `Pladsholder` or `Placeholder`.

## See it

You need the Node version in `.node-version`.

```sh
npm ci
npm run dev
```

## What to replace first

1. **The company and the address of the site:** `src/lib/site.ts`. It also holds the title, the
   description and the address of each page in both languages.
2. **The texts:** `src/lib/pages/`. Each file holds one page in both languages.
3. **The privacy page:** say what you really keep, why, for how long and who else sees it. If you add a
   form, statistics, a video or a map, change the page in the same pull request.
4. **The look:** `src/app.css` and `static/favicon.svg`.
5. **The photos:** see [pictures](#pictures).
6. **The picture shown when somebody shares a link:** make it with `npm run share`, name it in `shareImage` in
   `src/lib/site.ts`, and delete `static/pladsholder.png`. One you have made yourself is a PNG or JPEG of 1200 by 630
   pixels in `static/`.
7. **The draft switch:** set `draft` to `false` in `src/lib/site.ts` when the site is finished. Until
   then, search engines are asked to stay away. After that, the tests fail on every placeholder left.

A finished site that search engines should leave out, such as an example, also sets `searchable` to `false`
there. Its pages then ask not to be shown in search results.

For news, see [the news section](NEWS.md), and for opening hours, see [their page](HOURS.md).

To add another page, give it a name and texts in
`src/lib/site.ts`, write it in `src/lib/pages/`, and add it
to `contents` in `src/routes/[...path]/+page.svelte`. The menu, the sitemap and the tests follow.

## Pictures

Three commands make them, with the browser that the tests use. Install it once with
`npm exec -- playwright install chromium`.

| Command | What you get |
|---|---|
| `npm run photo -- ~/photo.jpg front` | `static/front.jpg`, light enough for the page and without the place it was taken. Two of them fit on one page. For a post, write `nyheder/` before the name |
| `npm run share -- ~/photo.jpg` | `static/del.jpg`, with the company's name, the heading of the front page, your colour and the photo. Leave the photo out for only the words |
| `npm run look` | A picture of every page on a phone and a computer. Open `look/index.html` to see them all at once before you show the site to anybody |

`npm run photo` prints the line to put in the page. Write what the photo shows in `alt`. The width and height keep the text
from jumping while the photo loads.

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
