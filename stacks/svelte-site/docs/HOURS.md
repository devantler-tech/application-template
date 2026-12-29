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

## Before the first hours

Replace the company's name, address and email in `src/lib/site.ts`. Search engines read them together with the hours.

## Add it to a site made before the section existed

Make a fresh site from the [application template](https://github.com/devantler-tech/application-template) beside your
own. Copy `src/lib/hours.json`, `src/lib/hours.ts`, `src/lib/hours.test.ts`, `src/lib/pages/Hours.svelte` and this page
from it. Then add the two lines with `hours` or `Hours` in its `src/routes/[...path]/+page.svelte` that import them, and
the one that shows them after the page's content.
