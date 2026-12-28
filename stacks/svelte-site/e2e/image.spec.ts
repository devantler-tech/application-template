import { expect, test } from '@playwright/test';

test('the image sends security headers and keeps only named files', async ({ page, request }) => {
	test.skip(!process.env.SITE_BASE_URL, 'only the image sends headers');
	for (const path of ['/', '/unknown/', '/robots.txt']) {
		const headers = (await request.get(path)).headers();
		expect(headers['content-security-policy']).toContain("default-src 'none'");
		expect(headers).toMatchObject({
			'x-content-type-options': 'nosniff',
			'referrer-policy': 'strict-origin-when-cross-origin',
			'strict-transport-security': 'max-age=31536000',
			'cache-control': 'no-cache',
			server: 'nginx'
		});
	}
	await page.goto('/');
	const style = await page.locator('link[rel="stylesheet"]').first().getAttribute('href');
	const styles = await request.get(new URL(style ?? '', page.url()).href);
	expect(styles.headers()['cache-control']).toContain('immutable');
	const slashless = await request.get('/kontakt', { maxRedirects: 0 });
	expect(slashless.status()).toBe(301);
	expect(slashless.headers()['location']).toBe('/kontakt/');
});
