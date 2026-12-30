# Opening hours

The contact page shows the hours for each day of the week, and days that differ, such as holidays. Search engines get
the same hours as structured data, so they can show whether you are open. The section is there as soon as
`src/lib/hours.json` holds a week, and gone again without one.

```json
{
  "week": [
    [{ "start": "09:00", "end": "12:00" }, { "start": "13:00", "end": "17:30" }],
    [{ "start": "09:00", "end": "17:30" }],
    [{ "start": "09:00", "end": "17:30" }],
    [{ "start": "09:00", "end": "17:30" }],
    [{ "start": "09:00", "end": "15:00" }],
    [],
    []
  ],
  "days": [
    { "date": "2027-12-24", "periods": [], "texts": { "da": "Juleaften", "en": "Christmas Eve" } }
  ]
}
```

| Field | What it is |
|---|---|
| `week` | Monday to Sunday. A day has the periods it is open, in order, and `[]` when it is closed. Write midnight at the end of a day as `24:00` |
| `days` | Days with other hours than usual: the date, its periods or `[]` for closed, and why in each language |

`npm test` names the day when something is wrong with it: a time that is not one, an end before its start, two periods
that overlap, or a date that is there twice.

A day that has passed is left out the next time the site is built. Until then it only shows a date in the past.

## Fetch the hours from an address

The hours can also come from the system where the customer writes the news, such as our customer portal. The command and
the workflow that [fetch the news](NEWS.md#fetch-the-posts-from-an-address) ask the same address with `/hours` after it,
and replace the hours with the ones they get:

```json
{ "week": [[{ "start": "09:00", "end": "17:30" }], [], [], [], [], [], []], "days": [] }
```

- **Without `days` in the answer,** the days in the file stay. The customer has not used them there yet.
- **Without a week at the address,** the hours in the file stay. That is when the address answers 404, or `week` is empty.
- **When something is wrong with the hours,** the command fails and nothing changes, not even the news.

## Before the first hours

Replace the company's name, address and email in `src/lib/site.ts`. Search engines read them together with the hours.
In `hours.json`, give a reason for each special day in every published language. If you fetch the hours, do this at the source.
In `src/lib/text/<language>/site.json`, `hours`, `closed` and `other` are the labels. The `locale` sets how dates look.

## Add it to a site made before the section existed

Make a fresh site from the [application template](https://github.com/devantler-tech/application-template) beside your
own. Copy `src/lib/hours.json`, `src/lib/hours.ts`, `src/lib/hours.test.ts`, `src/lib/pages/Hours.svelte` and this page
from it. Then add the two lines with `hours` or `Hours` in its `src/routes/[...path]/+page.svelte` that import them, and
the one that shows them after the page's content.
