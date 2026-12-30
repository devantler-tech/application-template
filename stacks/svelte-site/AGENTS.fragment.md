# Stack

- TypeScript, SvelteKit website built to finished files with `adapter-static`; no page needs a script
- Vitest for the page list, and Playwright with axe for accessibility, weight, loading time and
  placeholders on every page
- nginx serves the files with security headers (`nginx.conf`) when the site is a platform tenant

## Validation

Run `npm run lint`, `npm run check`, `npm test`, `npm run build` and `npm run test:browser`. The build
fails on a dead link inside the site. [Website starter](docs/WEBSITE.md) says what to replace first.
For sites with the add-on, follow [Visitor statistics](docs/VISITOR-STATISTICS.md).
