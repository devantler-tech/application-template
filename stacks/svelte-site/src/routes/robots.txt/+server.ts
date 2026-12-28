import { absolute, draft } from '#lib/site.js';

export const prerender = true;

export const GET = () =>
	new Response(
		draft ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${absolute('/sitemap.xml')}\n`,
		{ headers: { 'content-type': 'text/plain' } }
	);
