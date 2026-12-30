# Website starter

The site starts in Danish and English. [Tilføj et sprog](#tilføj-et-sprog) · [Add a language](#add-a-language)

It has a front page, a contact page and a
page about privacy. Every text you must write yourself says `Pladsholder` or `Placeholder`.

## See it

You need the Node version in `.node-version`.

```sh
npm ci
npm run dev
```

Already have a website? [Move its text, photos and old addresses](MOVE.md) with `npm run move`.

## What to replace first

1. Set the company details and the site address in `src/lib/site.ts`.
2. Edit the words in `src/lib/text/da/` and `src/lib/text/en/`. Each page has one file with its text,
   title, description and menu label. The layout is in `src/lib/pages/`.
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

## Add a phone number or booking page

In `src/lib/site.ts`, set `company.phone` to a number visitors can call, preferably with its
country code. Set `company.bookingUrl` to the HTTPS address of your existing booking page.
Leave either field empty to leave that option off.

The phone link appears on the contact page. When you set a booking address, the front and contact
pages show the booking link first and keep their existing ways to get in touch.
Explain on your privacy page that the booking service handles bookings and their information.

## Tilføj et sprog

Det gælder hjemmesiden, formularen og butikken. `svelte-accounts` har sine egne sider på dansk og engelsk.

Kun dansk? Skriv `export const languages = ['da'] as const;` i `src/lib/text.ts`. Lad de andre filer ligge.

1. Kopiér `src/lib/text/en/` til en mappe med den nye sprogkode under `src/lib/text/`.
2. Sæt teksterne ind. Behold navnene til venstre. I `site.json` skriver du sprogets navn og vælger
   format for datoer og tal i `locale`, fx `en-GB`. Skriv sidens korte adresse i `slug`, fx `contact`.
   Tjek også svar fra formularen og butikkens varer og vilkår, hvis du har dem.
3. Tilføj teksten til hver nyhed, hvert billede og hver særlig åbningsdag i `news.json` og `hours.json`
   i `src/lib/`. Henter du dem med `npm run news`, så ret dem ved kilden.
4. Føj sprogkoden til `languages` i `src/lib/text.ts`. Det første sprog har forsiden på `/`.
   De andre får hver sin adresse, fx `/en/`. Kør tjekket nedenfor. Mangler en tekst, får du sidens navn og sproget.

Med færdige tekster tog det ca. ét minut at tilføje et tredje sprog og bygge en side med butik.

## Add a language

These steps cover the website, form and shop. The separate `svelte-accounts` starter keeps its own Danish and English pages.

For Danish only, set `export const languages = ['da'] as const;` in `src/lib/text.ts`. Leave the other files in place.

1. Copy `src/lib/text/en/` beside itself. Name the new folder after the language code.
2. Replace the words on the right. Keep the keys on the left. In `site.json`, set the language name
   and the `locale` for dates and numbers, such as `en-GB`. Use a short `slug` like `contact` for each
   page except the front page. Include form replies and shop products and terms if present.
3. Add each post, picture description and special day's reason under the new code in `src/lib/news.json`
   and `src/lib/hours.json`. If you fetch [news](NEWS.md) and [hours](HOURS.md), update the source first.
4. Add the code to `languages` in `src/lib/text.ts`. The first language uses `/`. The rest get a prefix,
   such as `/en/`. Run the checks below. A missing text stops the build and names the page and language.

```sh
npm run check && npm test && npm run build && npm run test:browser
```

One timed run took 60 seconds to copy ready translations, add the code and build a shop with a form,
news and hours. Packages were installed. Translation, browser checks and publishing came separately.

To add a page, register its name and required words in `src/lib/site.ts`, add a JSON file in each
language folder and write the page in `src/lib/pages/`. Add it to `contents` in
`src/routes/[...path]/+page.svelte`. The menu, sitemap and tests follow. Privacy stays in the footer.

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
| `npm run build` | A text is missing or a link inside the site leads nowhere | |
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
