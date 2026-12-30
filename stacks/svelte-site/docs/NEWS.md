# News section

A list of posts and a page for each one, in every language the site has. The section is there as soon as
`src/lib/news.json` holds a post, and gone again with the last one. The menu, the sitemap and the browser tests
follow.

## Write a post

Add an entry to `src/lib/news.json`. The order in the file doesn't matter, because the newest date comes first.
Use one entry in `texts` for each language in `src/lib/text.ts`. If you fetch posts, translate them at the source.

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

If you [prepare a photo](WEBSITE.md#prepare-a-photo), move the WebP from `static/` into `static/nyheder/`
and use `/nyheder/` followed by its file name in the post.

To correct a post, change its entry. To remove it, delete the entry and its picture. `npm test` names the post
when something is wrong with it.

A post is shown exactly as it is written. HTML in it is shown as text, so a post can't run a script or load
anything from another website.

## Fetch the posts from an address

The posts can also come from another system, such as our customer portal, where the customer writes them:

```sh
npm run news -- https://example.com/news
```

The command replaces `src/lib/news.json` with the list at that address, and brings the pictures to `static/nyheder/`.
If a single post or picture can't be shown, or the address doesn't answer, the command fails and nothing changes. An
empty list removes every post, so don't also write posts by hand.

The list looks like the one above, but `picture` is only a file name. It ends in `-`, the first 12 characters of the
picture's SHA-256 and `.jpg`, so a damaged picture is refused. The command gets it from the address with `/` and that
name after it.

A post can have `saved`, the time it was last changed, such as `2027-01-05T09:00:00.000000Z`. The command keeps it. Next
time it adds the newest one to the address as `?shown=`, so our customer portal can tell the customer what is on the site.

The same command brings the [opening hours](HOURS.md#fetch-the-hours-from-an-address).

### Fetch them every hour

Set the repository variable `NEWS_ADDRESS` to the full HTTPS address. For our portal, put the portal's
origin before the path on the project's page. `.github/workflows/update-news.yaml` fetches the posts every hour.

- **When a post or the opening hours changed,** the workflow makes a pull request with `src/lib/news.json`,
  `src/lib/hours.json` and the pictures of the posts, and nothing else. It merges by itself when the site's required
  checks pass, and the site is then released as usual.
- **When nothing changed,** it does nothing. A newer list closes an older pull request that is still open.
- **When a post or the opening hours can't be shown,** the run fails and the site stays as it was.

Without the variable, the workflow is skipped. It needs a repository in devantler-tech, because our token broker gives
it the right to make the pull request. With another host, arrange for that host to build and publish each
merged change. Check a post and its removal on the website itself. A fetch alone cannot confirm publication.

## Before the first post

Edit the title and description in `src/lib/text/<language>/news.json` for each language.
Keep the post `id` the same in every language. Only the part before it changes.

## Add it to a site made before the section existed

Make a fresh site from the [application template](https://github.com/devantler-tech/application-template) beside
your own, and copy these files from it:

- `src/lib/news.json`, `src/lib/fetch-news.ts`, `src/lib/fetch-news.test.ts`, `src/lib/pages/News.svelte` and this page
- `src/lib/text/<language>/news.json` for each language. If you have no `src/lib/text.ts` yet, follow [Website](WEBSITE.md) first
- the files of the [opening hours](HOURS.md#add-it-to-a-site-made-before-the-section-existed), which the command also needs
- `.github/workflows/update-news.yaml` and `.github/scripts/propose-news.sh`
- `src/routes/[...path]/`, `src/routes/sitemap.xml/`, `src/lib/site.test.ts` and `e2e/site.spec.ts`

Copy the `news` command from its `package.json`. Then take `Post`, `posts`, `pageIds`, `news`, `sitePages` and
`findPage` from its `src/lib/site.ts`. Pages the site has added itself go back into `pageIds` and `contents`.
