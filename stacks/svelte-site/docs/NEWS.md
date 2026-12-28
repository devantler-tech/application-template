# News section

A list of posts and a page for each one, in every language the site has. The section is there as soon as
`src/lib/news.json` holds a post, and gone again with the last one. The menu, the sitemap and the browser tests
follow.

## Write a post

Add an entry to `src/lib/news.json`. The order in the file doesn't matter, because the newest date comes first.

```json
[
  {
    "id": "vi-aabner-i-odense",
    "date": "2027-01-05",
    "picture": "/nyheder/vi-aabner-i-odense.jpg",
    "texts": {
      "da": { "title": "Vi åbner i Odense", "text": "Første afsnit.\n\nAndet afsnit.", "picture": "Butikken set fra gaden" },
      "en": { "title": "We open in Odense", "text": "First paragraph.\n\nSecond paragraph.", "picture": "The shop from the street" }
    }
  }
]
```

| Field | What it is |
|---|---|
| `id` | The last part of the address: small letters a to z, numbers and hyphens. Keep it when you correct a post, so that links still work |
| `date` | The day the post is from |
| `picture` | May be left out. A JPEG, PNG or WebP of 200 kB at most in `static/nyheder/` |
| `texts` | A title of 60 characters at most and a text for each language, and what the picture shows. An empty line starts a new paragraph |

To correct a post, change its entry. To remove it, delete the entry and its picture. `npm test` names the post
when something is wrong with it.

A post is shown exactly as it is written. HTML in it is shown as text, so a post can't run a script or load
anything from another website.

## Before the first post

Replace the title and the description of `news` in `src/lib/site.ts`. They still say `Pladsholder`.

## Add it to a site made before the section existed

Make a fresh site from the [application template](https://github.com/devantler-tech/application-template) beside
your own, and copy these files from it:

- `src/lib/news.json`, `src/lib/pages/News.svelte` and this page
- `src/routes/[...path]/`, `src/routes/sitemap.xml/`, `src/lib/site.test.ts` and `e2e/site.spec.ts`

Then take `Post`, `posts`, `pageIds`, `news`, `sitePages` and `findPage` from its `src/lib/site.ts`. Pages the site
has added itself go back into `pageIds` and `contents`.
