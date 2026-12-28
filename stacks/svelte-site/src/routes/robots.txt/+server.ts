import { absolute, draft, searchable } from '#lib/site.js';

export const prerender = true;

// A search engine only sees that a page asks to be left out when it may read the page.
const rules = draft ? 'Disallow: /\n' : searchable ? `Allow: /\n\nSitemap: ${absolute('/sitemap.xml')}\n` : 'Allow: /\n';

export const GET = () => new Response(`User-agent: *\n${rules}`, { headers: { 'content-type': 'text/plain' } });
