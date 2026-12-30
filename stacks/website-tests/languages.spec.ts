import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { siteUrl } from '../src/lib/site';

// Independent of the site's page list. A language or page missing there must fail here.
const shop = existsSync('src/lib/shop.ts');
const sites = [
	{
		code: 'da', name: 'Dansk', locale: 'da_DK', home: '/', news: '/nyheder/', contact: '/kontakt/', privacy: '/privatliv/', shop: '/butik/',
		menu: ['Forside', 'Nyheder', 'Butik', 'Kontakt'], back: 'Alle nyheder', date: '5. marts 2026', post: 'Vi åbner klokken syv.',
		hours: 'Åbningstider', closed: 'Lukket', day: 'torsdag den 24. december 2099', price: 'Bestil og betal 45,00 kr. inkl. moms'
	},
	{
		code: 'en', name: 'English', locale: 'en_GB', home: '/en/', news: '/en/news/', contact: '/en/contact/', privacy: '/en/privacy/', shop: '/en/shop/',
		menu: ['Home', 'News', 'Shop', 'Contact'], back: 'All news', date: '5 March 2026', post: 'We open at seven.',
		hours: 'Opening hours', closed: 'Closed', day: 'Thursday, 24 December 2099', price: 'Order and pay DKK 45.00 incl. VAT'
	},
	{
		code: 'de', name: 'Deutsch', locale: 'de_DE', home: '/de/', news: '/de/aktuelles/', contact: '/de/kontakt/', privacy: '/de/datenschutz/', shop: '/de/laden/',
		menu: ['Startseite', 'Aktuelles', 'Laden', 'Kontakt'], back: 'Alle Meldungen', date: '5. März 2026', post: 'Wir öffnen um sieben.',
		hours: 'Öffnungszeiten', closed: 'Geschlossen', day: 'Donnerstag, 24. Dezember 2099', price: 'Zahlungspflichtig bestellen 45,00 DKK inkl. MwSt.'
	}
];
const paths = sites.map((site) => [
	site.home, site.news, ...(shop ? [site.shop] : []), site.contact, site.privacy, site.news + 'bread/'
]);

for (const [index, site] of sites.entries()) {
	test(`menu, language links and local formats (${site.code})`, async ({ page }) => {
		const menu = shop ? site.menu : site.menu.filter((_, i) => i !== 2);
		for (const [position, path] of paths[index].entries()) {
			expect((await page.goto(path))?.status()).toBe(200);
			await expect(page.locator('html')).toHaveAttribute('lang', site.code);
			await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', site.locale);
			await expect(page.locator('script:not([type="application/ld+json"]), link[rel="modulepreload"]')).toHaveCount(0);
			const links = page.locator('nav a:not([hreflang])');
			await expect(links).toHaveText(menu);
			for (const i of menu.keys()) await expect(links.nth(i)).toHaveAttribute('href', paths[index][i]);
			await expect(page.locator('nav a[hreflang]')).toHaveCount(sites.length - 1);
			for (const [i, other] of sites.entries()) {
				if (i === index) continue;
				const link = page.locator(`nav a[hreflang="${other.code}"]`);
				await expect(link).toHaveText(other.name);
				await expect(link).toHaveAttribute('lang', other.code);
				await expect(link).toHaveAttribute('href', paths[i][position]);
			}
			if (path.startsWith(site.news)) await expect(page.locator('time')).toHaveText(site.date);
			if (path === site.news + 'bread/') {
				await expect(page.locator('main')).toContainText(site.post);
				await expect(page.getByRole('link', { name: site.back })).toHaveAttribute('href', site.news);
			}
			if (path === site.contact) {
				await expect(page.getByRole('heading', { name: site.hours, exact: true })).toBeVisible();
				await expect(page.locator('main time')).toHaveText(site.day);
				await expect(page.locator('tbody tr').last()).toContainText(site.closed);
			}
			if (path === site.shop) await expect(page.getByRole('button').first()).toHaveText(site.price);
		}
		expect((await page.goto(site.home + 'unknown/'))?.status()).toBe(404);
		await expect(page).toHaveTitle('Siden findes ikke / Page not found / Seite nicht gefunden');
		await expect(page.locator('main a')).toHaveText(['Gå til forsiden', 'Go to the front page', 'Zur Startseite']);
		await expect(page.locator('main a').nth(index)).toHaveAttribute('href', site.home);
	});
}

test('the sitemap lists every translation of each address', async ({ request }) => {
	const sitemap = await (await request.get('/sitemap.xml')).text();
	const entries = [...sitemap.matchAll(/<url>(.*?)<\/url>/g)].map((match) => match[1]);
	expect(entries).toHaveLength(paths.flat().length);
	for (const addresses of paths) {
		for (const [position, path] of addresses.entries()) {
			const entry = entries.find((url) => url.includes(`<loc>${siteUrl}${path}</loc>`));
			for (const [i, site] of sites.entries()) {
				expect(entry).toContain(`hreflang="${site.code}" href="${siteUrl}${paths[i][position]}"`);
			}
		}
	}
});
