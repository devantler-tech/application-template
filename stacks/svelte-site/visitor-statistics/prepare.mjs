import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const policyLine = /^(\s*add_header Content-Security-Policy ")([^"\n]+)(" always;)$/m;
const websiteId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const dnsLabel = /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/;
const placeholder = /pladsholder|placeholder|example\.(com|net|org|invalid)/i;
const escapeHtml = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const words = {
	da: {
		title: 'Må vi tælle dit besøg?',
		summary: 'Besøgsstatistik hjælper os med at forstå, hvilke sider der bliver brugt.',
		allow: 'Ja tak',
		deny: 'Nej tak',
		settings: 'Indstillinger for besøgsstatistik',
		oldPrivacy: 'Siden sætter ingen cookies og henter intet fra andre firmaer.',
		noCookies: 'Siden sætter ingen cookies.',
		privacy: (operator, retention) => `Når du siger ja, sender vi sidens adresse uden søgeparametre og sidens sprog til ${operator}, der fører besøgsstatistikken. Tjenesten modtager også din IP-adresse og almindelige browseroplysninger med forespørgslen. Tallene gemmes i ${retention}. Du kan ændre dit valg under Indstillinger for besøgsstatistik nederst på siden.`
	},
	en: {
		title: 'May we count your visit?',
		summary: 'Visitor statistics help us understand which pages people use.',
		allow: 'Yes, count my visit',
		deny: 'No, thanks',
		settings: 'Visitor statistics settings',
		oldPrivacy: 'The site sets no cookies and loads nothing from other companies.',
		noCookies: 'The site sets no cookies.',
		privacy: (operator, retention) => `When you say yes, we send the page address without query parameters and the page language to ${operator}, who runs the visitor statistics. The service also receives your IP address and ordinary browser information with the request. The statistics are kept for ${retention}. You can change your choice under Visitor statistics settings at the bottom of the page.`
	}
};

function validate(config, languages, draft) {
	const url = URL.parse(config.origin);
	if (!url || url.protocol !== 'https:' || url.href !== `${url.origin}/` ||
		!url.hostname.split('.').every((label) => dnsLabel.test(label)) || !websiteId.test(config.websiteId)) {
		throw new Error('Visitor statistics needs an HTTPS origin without a path and an Umami website ID.');
	}
	const details = [config.operator, ...languages.map((language) => config.retention?.[language])];
	if (details.some((value) => typeof value !== 'string' || value.trim() === '' || (!draft && placeholder.test(value)))) {
		throw new Error('Fill in the statistics operator and the retention period for every published language.');
	}
	return { ...config, origin: url.origin };
}

function decoratePage(html, language, isPrivacy, config, policy, integrity) {
	const copy = words[language];
	if (!html.includes('</head>') || !html.includes('</main>') || !html.includes('</footer>')) {
		throw new Error('Cannot add visitor statistics without the website starter head, main and footer.');
	}

	const resources = `<meta http-equiv="Content-Security-Policy" content="${escapeHtml(policy)}"><link rel="stylesheet" href="/visitor-statistics.css"><script src="/visitor-statistics.js" defer integrity="${integrity}" data-visitor-statistics data-origin="${escapeHtml(config.origin)}" data-website-id="${config.websiteId}"></script>`;
	const panel = `<section class="statistics-panel" id="statistics-panel" data-statistics-panel aria-labelledby="statistics-title" hidden><h2 id="statistics-title" tabindex="-1">${copy.title}</h2><p>${copy.summary}</p><div class="statistics-choices"><button type="button" data-statistics-allow>${copy.allow}</button><button type="button" data-statistics-deny>${copy.deny}</button></div></section>`;
	const settings = `<p><button type="button" data-statistics-settings aria-expanded="false" hidden>${copy.settings}</button></p>`;
	let page = html
		.replace('</head>', () => `${resources}</head>`)
		.replace('</main>', () => `${panel}</main>`)
		.replace('</footer>', () => `${settings}</footer>`);

	if (isPrivacy) {
		const notice = escapeHtml(copy.privacy(config.operator, config.retention[language]));
		page = page
			.replace(copy.oldPrivacy, copy.noCookies)
			.replace('</main>', () => `<p>${notice}</p></main>`);
	}
	return page;
}

export function prepareVisitorStatistics({ root, settings, languages, sitePages, draft }) {
	const nginxPath = join(root, 'nginx.conf');
	const nginx = existsSync(nginxPath) ? readFileSync(nginxPath, 'utf8') : undefined;
	let nginxOutput = nginx;

	if (settings !== undefined) {
		const config = validate(settings, languages, draft);
		const script = readFileSync(new URL('./visitor-statistics.js', import.meta.url));
		const style = readFileSync(new URL('./visitor-statistics.css', import.meta.url));
		const integrity = `sha256-${createHash('sha256').update(script).digest('base64')}`;
		const policy = `script-src '${integrity}'; connect-src ${config.origin}`;
		if (nginx !== undefined) {
			if (!policyLine.test(nginx)) throw new Error('Cannot add visitor statistics to the nginx content policy.');
			nginxOutput = nginx.replace(policyLine, (_, start, original, end) => `${start}${original}; ${policy}${end}`);
		}

		const output = join(root, 'build');
		const pages = sitePages.flatMap(({ id, texts }) =>
			languages.map((language) => {
				const file = join(output, texts[language].path, 'index.html');
				const html = readFileSync(file, 'utf8');
				return { file, html: decoratePage(html, language, id === 'privacy', config, policy, integrity) };
			})
		);
		writeFileSync(join(output, 'visitor-statistics.js'), script);
		writeFileSync(join(output, 'visitor-statistics.css'), style);
		for (const { file, html } of pages) writeFileSync(file, html);
	}

	if (nginxOutput !== undefined) {
		const generated = join(root, '.svelte-kit');
		mkdirSync(generated, { recursive: true });
		writeFileSync(join(generated, 'site-nginx.conf'), nginxOutput);
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const { visitorStatistics: settings, languages, sitePages, draft } = await import('../src/lib/site.ts');
	prepareVisitorStatistics({ root: process.cwd(), settings, languages, sitePages, draft });
}
