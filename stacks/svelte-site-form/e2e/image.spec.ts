import { expect, test } from '@playwright/test';

test('the server sends security headers and keeps only named files', async ({ page, request }) => {
	for (const path of ['/', '/kontakt/', '/unknown/', '/robots.txt']) {
		const headers = (await request.get(path)).headers();
		expect(headers['content-security-policy']).toContain("default-src 'none'");
		expect(headers).toMatchObject({
			'x-content-type-options': 'nosniff',
			'referrer-policy': 'strict-origin-when-cross-origin',
			'strict-transport-security': 'max-age=31536000',
			'cache-control': path === '/kontakt/' ? 'no-store' : 'no-cache'
		});
	}
	await page.goto('/');
	const style = await page.locator('link[rel="stylesheet"]').first().getAttribute('href');
	const styles = await request.get(new URL(style ?? '', page.url()).href);
	expect(styles.headers()['cache-control']).toContain('immutable');
	const slashless = await request.get('/kontakt');
	expect(new URL(slashless.url()).pathname).toBe('/kontakt/');
});
