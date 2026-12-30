import { expect, test } from '@playwright/test';
import { oldAddresses } from '../src/lib/redirects';
import { findPage } from '../src/lib/site';

for (const { from, to } of oldAddresses()) {
	test(`old address ${from} leads straight to ${to || 'an unfinished destination'}`, async ({ request }) => {
		expect(to, `Choose a destination for ${from}`).not.toBe('');
		expect(findPage(from), `${from} is still a page. Remove it from the list.`).toBeUndefined();
		expect(findPage(to), `${from} leads to a missing page at ${to}`).toBeDefined();
		const old = await request.get(from, { maxRedirects: 0 });
		expect([301, 308], `No permanent redirect from ${from}`).toContain(old.status());
		expect(old.headers().location).toBe(to);
		const page = await request.get(to, { maxRedirects: 0 });
		expect(page.status(), `${from} must reach ${to} in one step`).toBe(200);
		expect(page.headers()['content-type']).toContain('text/html');
	});
}
