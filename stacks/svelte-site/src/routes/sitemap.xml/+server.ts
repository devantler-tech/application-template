import { absolute, languages, sitePages } from '#lib/site.js';

export const prerender = true;

export const GET = () => {
	const urls = sitePages.flatMap(({ texts }) => {
		const alternates = languages.map(
			(language) => `<xhtml:link rel="alternate" hreflang="${language}" href="${absolute(texts[language].path)}"/>`
		);
		return languages.map((language) => `<url><loc>${absolute(texts[language].path)}</loc>${alternates.join('')}</url>`);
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
