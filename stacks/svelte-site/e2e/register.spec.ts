import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('the public files for search engines survive the build', async ({ request }) => {
	const files = readdirSync('static');
	const keys = files.filter((name) => /^[a-f0-9]{32}\.txt$/.test(name));
	expect(keys).toHaveLength(1);
	const proofs = files.filter((name) => /^google[a-f0-9]{16}\.html$/.test(name));
	for (const name of [...keys, ...proofs]) {
		const response = await request.get('/' + name, { maxRedirects: 0 });
		expect(response.status()).toBe(200);
		const expected = name === keys[0] ? name.slice(0, -4) : 'google-site-verification: ' + name;
		expect(await response.text() === expected).toBe(true);
	}
});
