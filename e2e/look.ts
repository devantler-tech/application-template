import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { languages, sitePages } from '../src/lib/site';

// `npm run look`: every page on a phone and on a computer, in `look/`. A page that can't be shown fails with its address.
const addresses = sitePages.flatMap(({ texts }) => languages.map((language) => texts[language].path));
const unknown = '/unknown/';
const file = (path: string, device: string) => `${path.slice(1, -1).replaceAll('/', '-') || 'front'}-${device}.png`;

test.beforeAll(() => {
	mkdirSync('look', { recursive: true });
	const rows = [...addresses, unknown].map(
		(path) => `<h2>${path}</h2><img src="${file(path, 'phone')}" width="260" alt="Phone"> <img src="${file(path, 'computer')}" width="860" alt="Computer">`
	);
	writeFileSync(
		'look/index.html',
		`<!doctype html><meta charset="utf-8"><title>Every page</title><style>body{font-family:system-ui;background:#ddd}img{vertical-align:top}</style>${rows.join('\n')}\n`
	);
});

for (const path of [...addresses, unknown]) {
	test(path, async ({ page }, { project }) => {
		const missing: string[] = [];
		page.on('requestfailed', (request) => missing.push(request.url()));
		page.on('response', (response) => {
			if (!response.ok() && response.request().resourceType() !== 'document') missing.push(response.url());
		});
		const response = await page.goto(path, { waitUntil: 'networkidle' });
		expect(response?.status(), 'the page is not there').toBe(path === unknown ? 404 : 200);
		await page.screenshot({ path: `look/${file(path, project.name)}`, fullPage: true });
		expect(missing, 'the page misses a file').toEqual([]);
	});
}
