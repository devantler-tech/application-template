import { absolute, languages, pageIds, pages } from '#lib/site.js';

export const prerender = true;

export const GET = () => {
	const urls = pageIds.flatMap((id) => {
		const alternates = languages.map(
			(language) => `<xhtml:link rel="alternate" hreflang="${language}" href="${absolute(pages[id][language].path)}"/>`
		);
		return languages.map((language) => `<url><loc>${absolute(pages[id][language].path)}</loc>${alternates.join('')}</url>`);
	});
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`,
		{ headers: { 'content-type': 'application/xml' } }
	);
};
