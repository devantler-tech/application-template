import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareVisitorStatistics } from '../scripts/prepare-visitor-statistics.mjs';

const site = 'https://website.example.test';
const stats = 'https://stats.example.test';
const id = '44ec3110-26c2-4977-bdfd-a77c5d97487a';

async function installSite(page: Page, directory: string) {
	const views: unknown[] = [];
	await page.route(`${site}/**`, async (route) => {
		const url = new URL(route.request().url());
		const file = url.pathname.endsWith('/') ? join(url.pathname, 'index.html') : url.pathname;
		await route.fulfill({ path: join(directory, 'build', file) });
	});
	await page.route(`${stats}/**`, async (route) => {
		if (route.request().method() === 'POST') views.push(route.request().postDataJSON());
		await route.fulfill({
			status: 204,
			headers: {
				'access-control-allow-origin': site,
				'access-control-allow-methods': 'POST',
				'access-control-allow-headers': 'content-type'
			}
		});
	});
	return views;
}

test.describe('visitor statistics', () => {
	let directory: string;

	test.beforeAll(() => {
		directory = mkdtempSync(join(tmpdir(), 'site-statistics-browser-'));
		const paths = { en: { path: '/' }, da: { path: '/da/' } };
		mkdirSync(join(directory, 'build/da'), { recursive: true });
		for (const language of ['en', 'da'] as const) {
			writeFileSync(
				join(directory, 'build', paths[language].path, 'index.html'),
				`<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bakery</title></head><body><main><h1>Bakery</h1><a href="/da/">Dansk</a></main><footer></footer></body></html>`
			);
		}
		prepareVisitorStatistics({
			root: directory,
			settings: { origin: stats, websiteId: id, operator: 'Bakery', retention: { en: '30 days', da: '30 dage' } },
			languages: ['da', 'en'],
			sitePages: [{ id: 'front', texts: paths }],
			draft: false
		});
	});

	test.afterAll(() => rmSync(directory, { recursive: true, force: true }));

	test('waits for consent, counts one page view, and remembers withdrawal', async ({ page }) => {
		const views = await installSite(page, directory);
		await page.goto(`${site}/?ignored=private#also-ignored`);
		const settings = page.getByRole('button', { name: 'Visitor statistics settings' });
		const panel = page.getByRole('region', { name: 'May we count your visit?' });
		await expect(panel).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(views).toHaveLength(0);

		await panel.getByRole('button', { name: 'No, thanks' }).click();
		await page.reload();
		await expect(panel).toBeHidden();
		await expect(settings).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(views).toHaveLength(0);

		await settings.press('Enter');
		await expect(panel.getByRole('heading')).toBeFocused();
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
		await panel.getByRole('button', { name: 'Yes, count my visit' }).press('Enter');
		await expect.poll(() => views.length).toBe(1);
		expect(views[0]).toEqual({
			type: 'event',
			payload: { website: id, hostname: 'website.example.test', url: '/', language: 'en' }
		});

		await page.goto(`${site}/da/`);
		await expect.poll(() => views.length).toBe(2);
		const danishSettings = page.getByRole('button', { name: 'Indstillinger for besøgsstatistik' });
		await danishSettings.press('Enter');
		await page.getByRole('button', { name: 'Nej tak' }).press('Enter');
		await expect(danishSettings).toBeFocused();
		await page.reload();
		await page.waitForLoadState('networkidle');
		expect(views).toHaveLength(2);
	});
});
