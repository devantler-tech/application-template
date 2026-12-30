import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fixture } from './fixture.mjs';
import { move } from './move.mjs';

async function draft(t) {
	const root = await mkdtemp(join(tmpdir(), 'site-'));
	t.after(() => rm(root, { force: true, recursive: true }));
	const folder = join(root, 'move');
	const read = (file) => readFile(join(folder, file), 'utf8');
	return { root, folder, read, list: async () => JSON.parse(await read('redirects.json')) };
}

test('reads only sitemap pages, names missing and empty pages and keeps the old addresses', async (t) => {
	const { root, read, list, folder } = await draft(t);
	const warnings = t.mock.method(console, 'warn', () => {});
	const requests = [];
	const paths = ['/before', '/after/', '/empty', '/missing', '/elsewhere', '/before#title', 'https://other.example/'];
	const start = await fixture(t, (req, res) => {
		requests.push(req.url);
		if (req.url === '/sitemap.xml') {
			const urls = paths.map((path) => `<url><loc>${new URL(path, start)}</loc></url>`);
			return res.end(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
		}
		if (req.url === '/before') return res.writeHead(301, { location: '/after/' }).end();
		if (req.url === '/elsewhere') return res.writeHead(302, { location: '//other.example/' }).end();
		if (req.url === '/missing') return res.writeHead(404).end();
		res.setHeader('Content-Type', 'text/html; charset=utf-8');
		res.end(req.url === '/empty' ? '' : '<p>Læs <a href="/extra">mere</a></p>');
	});
	await move(start, root);
	assert.deepEqual(requests, ['/sitemap.xml', '/before', '/after/', '/empty', '/missing', '/elsewhere']);
	assert.deepEqual(await list(), ['/before', '/after/', '/empty', '/missing', '/elsewhere'].map((from) => ({ from, to: '' })));
	assert.deepEqual((await readdir(folder)).sort(), ['page-1.txt', 'page-2.txt', 'redirects.json']);
	assert.match(await read('page-1.txt'), /^http:\/\/old\.example\/after\//);
	assert.match(await read('page-1.txt'), /Læs mere/);
	assert.match(await read('page-2.txt'), /\/empty/);
	const log = warnings.mock.calls.map((call) => call.arguments[0]).join('\n');
	assert.match(log, /empty.*no body text/);
	assert.match(log, /missing.*404/);
	assert.match(log, /elsewhere.*same website/);
});

test('follows menu links without a sitemap and keeps only words and a clean copy of each photo', async (t) => {
	const { root, read, folder, list } = await draft(t);
	const requests = [];
	const image = await readFile(new URL('../static/pladsholder.png', import.meta.url));
	const large = Buffer.concat([image, Buffer.alloc(3_000_000), Buffer.from('GPSLocation')]);
	const photo = '/..%2f..%2fescaped.png?name=../../outside';
	const start = await fixture(t, (req, res) => {
		requests.push(req.url);
		assert.equal(req.method, 'GET');
		if (req.url === '/sitemap.xml') return res.writeHead(404).end();
		if (req.url === photo) return res.writeHead(200, {
			'content-type': 'image/png', 'content-disposition': 'attachment; filename="../../escaped.png"'
		}).end(large);
		res.setHeader('content-type', 'text/html');
		if (req.url !== '/') return res.end(`<img src="${photo}"><a href="/">Start</a>`);
		res.end(`<title>Brød &amp; kager</title><meta name="description" content="Frisk fra ovnen">
			<base href="https://elsewhere.example/"><meta http-equiv="refresh" content="0;url=/trap">
			<link rel="stylesheet" href="/trap"><style>body{background:url(/trap)}</style>
			<nav><a href="/..%2Fspecial#top">Menu</a><a href="//other.example/">Outside</a></nav>
			<main><script src="/trap"></script><script>fetch('/trap');document.title='trap'</script>
			<form action="/trap"><button>Submit</button><a href="/trap">Submit</a></form>
			<iframe src="/trap">Embedded</iframe><noscript>Tracking</noscript>
			<div class="CookieBanner">Cookies</div><footer>Footer</footer>
			<h1>Velkommen</h1><h2>Åbent</h2><p style="color:red" onclick="trap()">Se <b>vores</b> udvalg.</p>
			<img width="1" src="/pixel"><img src="https://other.example/photo"><img src="${photo}" onerror="trap()">
			<a href="/large.JPG"></a><a href="javascript:trap()"></a><a href="file:///trap"></a><a href="http://127.0.0.1/"></a></main>`);
	});
	await move(start, root);
	assert.deepEqual(requests, ['/sitemap.xml', '/', photo, '/..%2Fspecial']);
	assert.deepEqual((await list()).map(({ from }) => from), ['/', '/..%2Fspecial']);
	assert.deepEqual(await readdir(root), ['move']);
	assert.deepEqual((await readdir(folder)).sort(), ['page-1.txt', 'page-2.txt', 'photo-1.webp', 'redirects.json']);
	assert.equal(await read('page-1.txt'), 'http://old.example/\nTitle\nBrød & kager\nDescription\nFrisk fra ovnen\nHeadings\nVelkommen\nÅbent\nText\nSe vores udvalg.\nPhotos\nphoto-1.webp\n');
	assert.match(await read('page-2.txt'), /photo-1.webp/);
	const bytes = await readFile(join(folder, 'photo-1.webp'));
	assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
	assert.ok(bytes.length <= 200_000);
	assert.ok(!bytes.includes('GPSLocation'));
	await assert.rejects(move(start, root), { code: 'EEXIST' });
});

test('keeps Danish letters from old pages, whatever they are saved as', async (t) => {
	const { root, read } = await draft(t);
	const pages = {
		'/header': ['text/html; charset=ISO-8859-1', '', 'latin1'],
		'/meta': ['text/html', '<meta http-equiv="Content-Type" content="text/html; charset=windows-1252">', 'latin1'],
		'/silent': ['text/html', '', 'latin1'],
		'/unknown': ['text/html; charset=nonsense', '', 'latin1'],
		'/today': ['text/html', '<meta charset="utf-8">', 'utf8'],
		'/plain': ['text/html', '', 'utf8']
	};
	const start = await fixture(t, (req, res) => {
		if (req.url === '/sitemap.xml') {
			const urls = Object.keys(pages).map((path) => `<url><loc>${new URL(path, start)}</loc></url>`);
			return res.end(`<urlset>${urls.join('')}</urlset>`);
		}
		const [type, meta, encoding] = pages[req.url];
		res.setHeader('content-type', type);
		res.end(Buffer.from(`${meta}<title>Rødgrød</title><p>Æbler på en ø</p>`, encoding));
	});
	await move(start, root);
	for (const [index, path] of Object.keys(pages).entries()) {
		assert.match(await read(`page-${index + 1}.txt`), /Rødgrød[^]*Æbler på en ø/, path);
	}
});

test('stops before page 51 and says so', async (t) => {
	const { root, list } = await draft(t);
	const warnings = t.mock.method(console, 'warn', () => {});
	let pages = 0;
	const start = await fixture(t, (req, res) => {
		if (req.url === '/sitemap.xml') return res.end('<!DOCTYPE urlset SYSTEM "http://old.example/trap"><urlset><url><loc>/trap</loc></url></urlset>');
		res.setHeader('content-type', 'text/html');
		assert.notEqual(req.url, '/trap');
		res.end(`<a href="/${++pages}">Next</a>`);
	});
	await move(start, root);
	assert.equal(pages, 50);
	assert.equal((await list()).length, 50);
	assert.match(warnings.mock.calls.at(-1).arguments[0], /50 pages.*more/);
});

test('a linked output folder cannot send files elsewhere', async (t) => {
	const { root, folder } = await draft(t);
	const outside = await draft(t);
	await symlink(outside.root, folder, 'dir');
	const start = await fixture(t, () => assert.fail('Unexpected request'));
	await assert.rejects(move(start, root), { code: 'EEXIST' });
	assert.deepEqual(await readdir(outside.root), []);
});
