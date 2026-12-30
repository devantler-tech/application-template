import { existsSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { words } from '../src/lib/text';
import { comingDays, hours, structuredHours, today } from '../src/lib/hours';
import { absolute, company, draft, languages, pages, searchable, shareImage, sitePages, visitorStatistics } from '../src/lib/site';

// The most a page may load, and the longest it may take on a slow phone connection.
const limits = { bytes: 300_000, requests: 15, largestPaint: 2_500 };
const placeholder = /pladsholder|placeholder|example\.(com|net|org|invalid)/i;
const locales: Record<string, string> = { da: 'da_DK', en: 'en_GB' };
const image = Boolean(process.env.SITE_BASE_URL);
const collector = visitorStatistics ? new URL(visitorStatistics.origin).origin : undefined;

if (collector) {
	test.beforeEach(async ({ page }) => {
		// Record a request if one is made, and keep it inside the browser test.
		await page.route(`${collector}/**`, (route) => route.abort());
	});
}

for (const { texts } of sitePages) {
	for (const language of languages) {
		const { path, title, description } = texts[language];

		test.describe(path, () => {
			test('works for everyone', async ({ page }) => {
				await page.goto(path);
				if (collector) {
					await expect(page.locator('[data-statistics-panel]')).toBeVisible();
				}
				const { violations } = await new AxeBuilder({ page }).analyze();
				expect(violations.map((violation) => ({ rule: violation.id, elements: violation.nodes.map((node) => node.html) }))).toEqual([]);
				const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
				expect(tooWide, 'the page scrolls sideways').toBeLessThanOrEqual(0);
				await page.keyboard.press('Tab');
				await expect(page.locator('a.skip')).toBeFocused();
				await page.keyboard.press('Enter');
				await expect(page.locator('main')).toBeFocused();
			});

			test('leads to the privacy page from the bottom, not from the menu', async ({ page }) => {
				await page.goto(path);
				const link = `a[href="${pages.privacy[language].path}"]`;
				await expect(page.locator(`footer ${link}`)).toHaveCount(1);
				await expect(page.locator(`nav ${link}`)).toHaveCount(0);
			});

			test('can be found by search engines', async ({ page }) => {
				await page.goto(path);
				await expect(page).toHaveTitle(title);
				await expect(page.locator('html')).toHaveAttribute('lang', language);
				await expect(page.locator('h1')).toHaveCount(1);
				await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
				await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', absolute(path));
				await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(draft || !searchable ? 1 : 0);
				for (const other of languages) {
					await expect(page.locator(`link[rel="alternate"][hreflang="${other}"]`)).toHaveAttribute('href', absolute(texts[other].path));
				}
			});

			test('shows a title, a text and a picture when somebody shares it', async ({ page, request }) => {
				await page.goto(path);
				const shared = { type: 'website', title, description, url: absolute(path), locale: locales[language] ?? words[language].locale.replace('-', '_'), image: absolute(shareImage) };
				for (const [name, value] of Object.entries(shared)) {
					await expect(page.locator(`meta[property="og:${name}"]`)).toHaveAttribute('content', value);
				}
				await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
				expect((await request.get(shareImage)).ok(), 'the picture is missing').toBe(true);
				const size = await page.evaluate(async (address) => {
					const picture = new Image();
					picture.src = address;
					await picture.decode();
					return [picture.naturalWidth, picture.naturalHeight];
				}, shareImage);
				expect(size, 'the picture has another size than services expect').toEqual([1200, 630]);
			});

			test('is light, fast and keeps to this site', async ({ page, context, baseURL }) => {
				const session = await context.newCDPSession(page);
				// A slow phone on a slow 4G connection, as Lighthouse simulates it.
				await session.send('Network.enable');
				await session.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 204_800, uploadThroughput: 93_750 });
				await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
				const addresses: string[] = [];
				let bytes = 0;
				page.on('request', (request) => addresses.push(request.url()));
				session.on('Network.loadingFinished', (event) => {
					bytes += event.encodedDataLength;
				});
				await page.goto(path, { waitUntil: 'networkidle' });
				if (collector) {
					await expect(page.locator('[data-statistics-panel]')).toBeVisible();
					expect(
						addresses.filter((address) => new URL(address).origin === collector),
						'the collector received a request before the visitor answered'
					).toEqual([]);
				}
				const largestPaint = await page.evaluate(
					() =>
						new Promise<number>((resolve) => {
							new PerformanceObserver((list) => {
								resolve(list.getEntries().at(-1)?.startTime ?? Infinity);
							}).observe({ type: 'largest-contentful-paint', buffered: true });
						})
				);
				expect(bytes, 'nothing was measured').toBeGreaterThan(0);
				expect(bytes, 'the page is too heavy').toBeLessThanOrEqual(limits.bytes);
				expect(addresses.length, 'the page asks for too many files').toBeLessThanOrEqual(limits.requests);
				expect(largestPaint, 'the page is too slow').toBeLessThanOrEqual(limits.largestPaint);
				expect(addresses.filter((address) => !address.startsWith(baseURL + '/')), 'the page uses an outside service').toEqual([]);
				expect(await context.cookies(), 'the page sets cookies').toEqual([]);
			});

			test('has no placeholder left', async ({ request }) => {
				test.skip(draft, 'the site is still a draft');
				const html = await (await request.get(path)).text();
				expect(html.split('\n').filter((line) => placeholder.test(line)), 'a placeholder is left').toEqual([]);
			});
		});
	}
}

test('search engines are told about every page, or to stay away', async ({ request }) => {
	const robots = await (await request.get('/robots.txt')).text();
	const sitemap = await (await request.get('/sitemap.xml')).text();
	expect(robots.includes('Disallow: /'), 'only a draft is closed').toBe(draft);
	expect(robots.includes(`Sitemap: ${absolute('/sitemap.xml')}`), 'only a finished site for search engines lists its pages').toBe(!draft && searchable);
	const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
	expect(listed).toEqual(sitePages.flatMap(({ texts }) => languages.map((language) => absolute(texts[language].path))));
});

test('an unknown address says so', async ({ page }) => {
	const missing: string[] = [];
	page.on('requestfailed', (request) => missing.push(request.url()));
	for (const path of new Set(['/unknown/', '/en/unknown/', ...languages.map((language) => pages.front[language].path + 'unknown/')])) {
		const response = await page.goto(path);
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading')).toHaveText(languages[0] === 'da' ? 'Siden findes ikke' : words[languages[0]].missing);
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	}
	expect(missing, 'the page has its look at any depth').toEqual([]);
});

test('the server sends security headers and keeps only named files', async ({ page, request }) => {
	test.skip(!image && !existsSync('server.js'), 'the preview of the finished files sends no headers');
	for (const path of ['/', '/unknown/', '/robots.txt']) {
		const headers = (await request.get(path)).headers();
		expect(headers['content-security-policy']).toContain("default-src 'none'");
		expect(headers).toMatchObject({
			'x-content-type-options': 'nosniff',
			'referrer-policy': 'strict-origin-when-cross-origin',
			'strict-transport-security': 'max-age=31536000',
			'cache-control': 'no-cache'
		});
	}
	await page.goto('/');
	const style = await page.locator('link[rel="stylesheet"]').first().getAttribute('href');
	const styles = await request.get(new URL(style ?? '', page.url()).href);
	expect(styles.headers()['cache-control']).toContain('immutable');
	const contact = pages.contact[languages[0]].path;
	const slashless = await request.get(contact.slice(0, -1), { maxRedirects: 0 });
	expect([301, 308]).toContain(slashless.status());
	expect(new URL(slashless.headers()['location'], slashless.url()).href).toBe(new URL(contact, slashless.url()).href);
});

for (const language of languages) {
	const { path } = pages.contact[language];

	test(`${path} shows only the contact options the owner sets`, async ({ page }) => {
		const front = pages.front[language];
		const main = page.getByRole('main');
		const booking = main.getByRole('link', { name: words[language].book, exact: true });

		await page.goto(front.path);
		if (company.bookingUrl) {
			await expect(booking).toHaveAttribute('href', company.bookingUrl);
			await expect(main.locator('a.action').first()).toHaveAttribute('href', company.bookingUrl);
			await expect(main.getByRole('link', { name: front.action, exact: true })).toHaveAttribute('href', path);
		} else {
			await expect(booking).toHaveCount(0);
			await expect(main.locator('a.action').first()).toHaveAttribute('href', path);
		}

		await page.goto(path);
		if (company.bookingUrl) {
			await expect(booking).toHaveAttribute('href', company.bookingUrl);
			await expect(main.locator('a.action').first()).toHaveAttribute('href', company.bookingUrl);
		} else {
			await expect(booking).toHaveCount(0);
		}
		await expect(main.getByRole('link', { name: company.email, exact: true })).toHaveAttribute('href', `mailto:${company.email}`);

		const phone = main.locator('a[href^="tel:"]');
		if (company.phone) {
			await expect(phone).toHaveAttribute('href', `tel:${company.phone.replace(/[^+\d]/g, '')}`);
			await expect(phone).toContainText(company.phone);
		} else {
			await expect(phone).toHaveCount(0);
		}
	});

	test(`${path} says when it is open, to people and to search engines`, async ({ page }) => {
		await page.goto(path);
		const structured = page.locator('script[type="application/ld+json"]');
		await expect(structured).toHaveCount(hours.week.length > 0 ? 1 : 0);
		if (hours.week.length === 0) return;
		expect(JSON.parse((await structured.textContent()) ?? '')).toEqual(structuredHours(hours, today()));
		await expect(page.getByRole('rowheader')).toHaveCount(7);
		const days = comingDays(hours, today());
		await expect(page.locator('main time')).toHaveCount(days.length);
		for (const { texts } of days) await expect(page.locator('main')).toContainText(texts[language]);
	});
}
