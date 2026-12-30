import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { generateKeyPairSync, verify } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const root = 'https://bakery.test/';
const pages = [root, root + 'en/'];
const site = { type: 'SITE', identifier: root };
const sitemap = root + 'sitemap.xml';
const key = 'abc0123456789def'.repeat(2);
const file = 'google12cfc68677988bb4.html';
const bing = 'https://api.indexnow.org/indexnow';
const login = 'https://oauth2.googleapis.com/token';
const api = 'https://www.googleapis.com';
const token = api + '/siteVerification/v1/token';
const insert = api + '/siteVerification/v1/webResource?verificationMethod=FILE';
const add = api + '/webmasters/v3/sites/' + encodeURIComponent(root);
const submit = add + '/sitemaps/' + encodeURIComponent(sitemap);
const owner = 'owner@bakery.test';
const email = 'machine@account.test';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const credentials = JSON.stringify({
	client_email: email, private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
	token_uri: 'https://wrong.test/' // The login address must be fixed.
});

async function website(t) {
	const dir = mkdtempSync(join(tmpdir(), 'register-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const path = (name) => join(dir, name);
	for (const name of ['package.json', 'scripts/register.mjs', 'src/routes/sitemap.xml', 'src/routes/robots.txt']) {
		cpSync(name, path(name), { recursive: true });
	}
	mkdirSync(path('src/lib'));
	mkdirSync(path('static'));
	writeFileSync(path('static/' + key + '.txt'), key);
	const settings = (origin = 'https://bakery.test', draft = false, searchable = true) => writeFileSync(path('src/lib/site.ts'), [
		'export const siteUrl = ' + JSON.stringify(origin) + ';',
		'export const draft = ' + draft + ', searchable = ' + searchable + ';',
		'export const absolute = (path) => new URL(path, siteUrl).href;',
		"export const languages = ['da', 'en'];",
		"export const sitePages = [{ texts: { da: { path: '/' }, en: { path: '/en/' } } }];"
	].join('\n'));
	settings();
	const route = async (name) => (await import(pathToFileURL(path('src/routes/' + name + '/+server.ts')))).GET().text();
	const replies = {
		[root + 'robots.txt']: await route('robots.txt'),
		[sitemap]: await route('sitemap.xml'),
		[root + key + '.txt']: key,
		[root + file]: (res) => res.end(readFileSync(path('static/' + file))),
		[bing]: 202,
		[login]: { access_token: 'secret-access' },
		[token]: { method: 'FILE', token: file },
		[insert]: { site, owners: [email, owner] },
		[add]: 204, [submit]: 204
	};
	for (const page of pages) replies[page] = '<head><link rel="canonical" href="' + page + '"/></head>';

	// Route all three services through loopback. Nothing in the command can select a test endpoint.
	const calls = [];
	const server = createServer(async (req, res) => {
		const url = req.url.slice(1);
		let body = '';
		for await (const chunk of req) body += chunk;
		calls.push({ url, method: req.method, headers: req.headers, body });
		const reply = Object.hasOwn(replies, url) ? replies[url] : 404;
		if (typeof reply === 'function') return reply(res);
		if (typeof reply === 'number') return res.writeHead(reply).end('private-reply secret-access');
		res.end(typeof reply === 'string' ? reply : JSON.stringify(reply));
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	t.after(() => server.close());
	writeFileSync(path('local.mjs'), [
		'const send = globalThis.fetch;',
		'globalThis.fetch = (url, options) => {',
		'  if (options.redirect !== "error" || !options.signal) throw Error();',
		'  return send("http://127.0.0.1:' + server.address().port + '/" + url, options);',
		'};'
	].join('\n'));

	async function run(code = 0, account = credentials, customer = owner) {
		calls.length = 0;
		const env = { GOOGLE_SERVICE_ACCOUNT: account, GOOGLE_OWNER: customer };
		const args = ['--import', './local.mjs', 'scripts/register.mjs'];
		const result = await promisify(execFile)(process.execPath, args, { cwd: dir, env, timeout: 15_000 }).catch((error) => error);
		const output = result.stdout + result.stderr;
		assert.equal(result.code ?? 0, code, output);
		assert.doesNotMatch(output, /secret-access|private-reply|PRIVATE KEY|eyJ|google12cfc|machine@|abc01234/);
		return output;
	}
	const providers = () => calls.map(({ url }) => url).filter((url) => !url.startsWith(root));
	return { settings, path, calls, replies, run, providers };
}

test('the signed login, owner and sitemap reach only the intended services, once', async (t) => {
	const { calls, run, providers, path } = await website(t);
	await run();
	assert.deepEqual(providers(), [login, token, bing, insert, add, submit]);
	const call = (url) => calls.find((entry) => entry.url === url);
	const form = new URLSearchParams(call(login).body);
	assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
	assert.match(call(login).headers['content-type'], /^application\/x-www-form-urlencoded/);
	const [header, claims, signature] = form.get('assertion').split('.');
	const decode = (part) => JSON.parse(Buffer.from(part, 'base64url'));
	assert.deepEqual(decode(header), { alg: 'RS256', typ: 'JWT' });
	const { iat, exp, iss, aud, scope } = decode(claims);
	assert.equal(iss, email);
	assert.equal(aud, login);
	assert.equal(scope, api + '/auth/siteverification ' + api + '/auth/webmasters');
	assert.ok(Math.abs(Date.now() / 1000 - iat) < 30 && exp > iat && exp - iat <= 3600);
	assert.ok(verify('RSA-SHA256', Buffer.from(header + '.' + claims), publicKey, Buffer.from(signature, 'base64url')));
	for (const { url, headers, method, body } of calls) {
		assert.equal(headers.authorization, url.startsWith(api + '/') ? 'Bearer secret-access' : undefined);
		assert.equal(method, url.startsWith(root) ? 'GET' : [add, submit].includes(url) ? 'PUT' : 'POST');
		if (method !== 'POST') assert.equal(body, '');
	}
	assert.deepEqual(JSON.parse(call(token).body), { site, verificationMethod: 'FILE' });
	assert.deepEqual(JSON.parse(call(insert).body), { site, owners: [owner] });
	assert.deepEqual(JSON.parse(call(bing).body), { host: 'bakery.test', key, urlList: pages });
	assert.ok(call(root + file) && calls.indexOf(call(root + file)) < calls.indexOf(call(insert)));
	for (const url of [...pages, sitemap, root + key + '.txt']) {
		assert.ok(call(url) && calls.indexOf(call(url)) < calls.indexOf(call(login)));
	}
	assert.equal(readFileSync(path('static/' + file), 'utf8'), 'google-site-verification: ' + file);
	const snapshot = () => readdirSync(path('.'), { recursive: true }).map((name) => {
		const info = statSync(path(name));
		return [name, info.mtimeMs, info.isFile() && readFileSync(path(name), 'utf8')];
	});
	const before = snapshot();
	assert.doesNotMatch(JSON.stringify(before), /secret-access|PRIVATE KEY|machine@|owner@|eyJ/);
	await run();
	assert.deepEqual(providers(), []);
	assert.deepEqual(snapshot(), before);
});

test('a draft, a hidden site and unsafe site addresses make no requests', async (t) => {
	const { calls, settings, run } = await website(t);
	for (const args of [[undefined, true], [undefined, false, false], ['http://bakery.test'], ['https://example.invalid'],
		['https://user@bakery.test'], ['https://bakery.test/path'], ['https://bakery.test:123']]) {
		settings(...args);
		await run(1);
		assert.deepEqual(calls, []);
	}
});

test('a changed sitemap, a draft online, a dead page or a wrong key stops both services', async (t) => {
	const { replies, run, providers } = await website(t);
	const redirect = (res) => res.writeHead(302, { location: 'https://elsewhere.test' }).end();
	const html = replies[pages[1]];
	for (const [url, bad] of [
		[sitemap, 404], [sitemap, redirect], [sitemap, '<urlset/>'],
		...[root, 'https://bakery.test.evil/', 'http://bakery.test/', root + 'unlisted/'].map((other) =>
			[sitemap, replies[sitemap].replace('<loc>' + pages[1], '<loc>' + other)]),
		[root + 'robots.txt', 'User-agent: *\nDisallow: /'], [root, 503], [pages[1], redirect],
		[pages[1], html.replace(pages[1], root)], [pages[1], html.replace('</head>', '<meta name="robots" content="noindex"></head>')],
		[pages[1], (res) => res.writeHead(200, { 'x-robots-tag': 'noindex' }).end(html)],
		[root + key + '.txt', key + '\n']
	]) {
		const good = replies[url];
		replies[url] = bad;
		await run(1);
		assert.deepEqual(providers(), []);
		replies[url] = good;
	}
});

test('a missing login still tells Bing and points to the customer guide', async (t) => {
	const { run, providers, replies } = await website(t);
	replies[bing] = 200;
	const output = await run(0, '', '');
	assert.deepEqual(providers(), [bing]);
	assert.match(output, /GOOGLE_SERVICE_ACCOUNT mangler/);
	assert.match(output, /customer steps in docs\/REGISTER.md/);
	await run();
	assert.deepEqual(providers(), [login, token, insert, add, submit]);
});

test('Google needs the customer and a safe, exact file that stays online', async (t) => {
	const { path, run, replies, providers } = await website(t);
	for (const customer of ['', email, 'bad']) {
		await run(1, credentials, customer);
		assert.deepEqual(providers(), []);
	}
	const original = replies[token];
	replies[token] = { method: 'FILE', token: '../outside.html' };
	await run(1);
	assert.deepEqual(readdirSync(path('static')), [key + '.txt']);
	assert.throws(() => statSync(path('outside.html')), { code: 'ENOENT' });
	replies[token] = original;
	replies[root + file] = 'wrong file';
	await run(1);
	assert.deepEqual(providers(), [login, token]);
	writeFileSync(path('static/' + file), 'keep this');
	await run(1);
	assert.equal(readFileSync(path('static/' + file), 'utf8'), 'keep this');
	rmSync(path('static/' + file));
	symlinkSync(path('outside'), path('static/' + file));
	await run(1);
	assert.throws(() => statSync(path('outside')), { code: 'ENOENT' });
});

test('a release that closes the site while publishing the proof stops registration', async (t) => {
	const { replies, run, providers } = await website(t);
	replies[token] = (res) => {
		replies[root + 'robots.txt'] = 'User-agent: *\nDisallow: /';
		res.end(JSON.stringify({ method: 'FILE', token: file }));
	};
	await run(1);
	assert.deepEqual(providers(), [login, token]);
});

test('a refusal, bad JSON or an unconfirmed owner stops the next step without printing the reply', async (t) => {
	const { run, replies, providers } = await website(t);
	await run(1, 'private-reply');
	assert.deepEqual(providers(), []);
	for (const [url, bad] of [[login, 401], [token, 'private-reply'], [bing, 204], [bing, 403], [insert, 403],
		[insert, { site, owners: [email] }], [add, 403], [submit, 403]]) {
		const good = replies[url];
		replies[url] = bad;
		await run(1);
		assert.equal(providers().at(-1), url);
		replies[url] = good;
	}
	await run();
	assert.equal(providers().filter((url) => url === bing).length, 0);
});

test('limits apply while reading the body, even without a content length or a final chunk', async (t) => {
	const { run, replies, providers } = await website(t);
	for (const [url, bytes] of [[sitemap, 1_000_001], [root, 300_001], [login, 64_001]]) {
		const good = replies[url];
		replies[url] = (res) => res.write('x'.repeat(bytes));
		assert.match(await run(1), /too large/);
		replies[url] = good;
	}
	replies[root] = (res) => res.write('private-reply');
	await run(1);
	assert.deepEqual(providers(), []);
});
