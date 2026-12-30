import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareVisitorStatistics } from '../visitor-statistics/prepare.mjs';

const original = '<html lang="en"><head></head><body><main>The site sets no cookies and loads nothing from other companies.</main><footer></footer></body></html>';
const nginx = 'add_header Content-Security-Policy "default-src \'none\'; style-src \'self\'" always;\n';
const settings = {
	origin: 'https://stats.example.test',
	websiteId: '44ec3110-26c2-4977-bdfd-a77c5d97487a',
	operator: 'Stats & Co',
	retention: { en: '30 days' }
};

function fixture(t) {
	const root = mkdtempSync(join(tmpdir(), 'site-statistics-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const page = join(root, 'build/index.html');
	mkdirSync(join(root, 'build'));
	writeFileSync(page, original);
	writeFileSync(join(root, 'nginx.conf'), nginx);
	return {
		root,
		page,
		languages: ['en'],
		sitePages: [{ id: 'privacy', texts: { en: { path: '/' } } }],
		draft: false
	};
}

test('disabled leaves every website byte and the nginx policy unchanged', (t) => {
	const input = fixture(t);
	prepareVisitorStatistics(input);

	assert.equal(readFileSync(input.page, 'utf8'), original);
	assert.deepEqual(readdirSync(join(input.root, 'build')), ['index.html']);
	assert.equal(readFileSync(join(input.root, '.svelte-kit/site-nginx.conf'), 'utf8'), nginx);
});

test('enabling adds the consent controls and limits the policy to one script and collector', (t) => {
	const input = fixture(t);
	prepareVisitorStatistics({ ...input, settings });

	const html = readFileSync(input.page, 'utf8');
	const deployedPolicy = readFileSync(join(input.root, '.svelte-kit/site-nginx.conf'), 'utf8');
	const integrity = html.match(/integrity="(sha256-[^"]+)"/)?.[1];
	assert.ok(integrity);
	assert.ok(html.includes('data-statistics-settings'));
	assert.ok(html.includes('Stats &amp; Co'));
	assert.ok(html.includes('30 days'));
	assert.ok(!html.includes('loads nothing from other companies'));
	assert.ok(deployedPolicy.includes(`script-src '${integrity}'; connect-src ${settings.origin}`));
	assert.ok(!deployedPolicy.includes("script-src 'self'"));
});

test('invalid origins and unfinished privacy text stop the build before adding assets', (t) => {
	const input = fixture(t);
	for (const origin of ['http://stats.example.test', 'https://stats.example.test/path', 'https://stats.example.test;foo']) {
		assert.throws(() => prepareVisitorStatistics({ ...input, settings: { ...settings, origin } }), /HTTPS origin/);
	}
	assert.throws(() => prepareVisitorStatistics({ ...input, settings: { ...settings, operator: 'Placeholder' } }), /statistics operator/);
	assert.deepEqual(readdirSync(join(input.root, 'build')), ['index.html']);
});
