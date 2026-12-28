# Stack

- TypeScript, SvelteKit website served by Node with `adapter-node` and `server.js`. Every page is a finished
  file except the contact page, and no page needs a script
- Amazon SES sends what visitors write to one mailbox. The pod signs in with a short-lived token, so there is
  no password. Nothing visitors write is stored or logged
- Vitest for the page list and the form, and Playwright with axe for every page and the form as a visitor
  uses it

## Validation

Run `npm run lint`, `npm run check`, `npm test`, `npm run build` and `npm run test:browser`. The build
fails on a dead link inside the site. [Website starter](docs/WEBSITE.md) says what to replace first, and
[contact form](docs/CONTACT-FORM.md) how the form gets its sender.
