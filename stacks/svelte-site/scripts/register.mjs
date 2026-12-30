#!/usr/bin/env node
import { hash, sign } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { draft, searchable, siteUrl } from '#lib/site.ts';
import { GET as robots } from '../src/routes/robots.txt/+server.ts';
import { GET as sitemap } from '../src/routes/sitemap.xml/+server.ts';

const root = siteUrl + '/';
const map = root + 'sitemap.xml';
const site = { type: 'SITE', identifier: root };
const api = 'https://www.googleapis.com';
const verification = api + '/siteVerification/v1';
const indexNow = 'https://api.indexnow.org/indexnow';
const deadline = AbortSignal.timeout(7 * 60_000);

// Only messages we wrote can reach the terminal. Even a JSON parse error can quote a secret.
class Problem extends Error {}
function check(ok, message) {
	if (!ok) throw new Problem(message);
}

async function request(url, options = {}, limit = 64_000) {
	const signal = AbortSignal.any([deadline, AbortSignal.timeout(10_000)]);
	const answer = await fetch(url, { ...options, redirect: 'error', signal });
	const { status } = answer;
	check(status === 200 || (url === indexNow && status === 202) || (options.method === 'PUT' && status === 204), 'HTTP ' + status);
	if (url.startsWith(root)) check(!/noindex|none/i.test(answer.headers.get('x-robots-tag')), 'X-Robots-Tag');
	const chunks = [];
	let size = 0;
	for await (const chunk of answer.body ?? []) {
		size += chunk.length;
		check(size <= limit, 'Svaret er for stort. / The reply is too large.');
		chunks.push(chunk);
	}
	return Buffer.concat(chunks).toString('utf8');
}

async function livePages() {
	check(draft === false && searchable === true, 'Siden er lukket for søgemaskiner. / The site is closed to search engines.');
	const { origin, protocol, hostname, port } = new URL(siteUrl);
	check(protocol === 'https:' && origin === siteUrl && !port && /^[a-z0-9.-]+\.[a-z]+$/.test(hostname) &&
		!/\.(invalid|localhost|local)$|^example\.(org|com|net)$/.test(hostname), 'Tjek siteUrl. / Check siteUrl.');

	// Compare with the very same routes that built the site, including every language and post.
	check(await request(root + 'robots.txt') === await robots().text(), 'Tjek robots.txt. / Check robots.txt.');
	const xml = await request(map, {}, 1_000_000);
	const pages = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]);
	check(xml === await sitemap().text() && pages.length > 0 && pages.length <= 500 && new Set(pages).size === pages.length &&
		pages.every((page) => page.startsWith(root) && /^([a-z0-9-]+\/)*$/.test(page.slice(root.length))),
		'Tjek sitemap.xml. / Check sitemap.xml.');

	for (const page of pages) {
		const html = await request(page, {}, 300_000);
		// A tag inside a comment counts too: it stops the command, which is the safe side.
		const head = html.split('</head>')[0];
		const links = head.match(/<link\b[^>]*\srel=["']?canonical\b[^>]*>/gi) ?? [];
		const hidden = /<meta\b(?=[^>]*\sname=["']?(robots|googlebot|bingbot)\b)[^>]*\b(noindex|none)\b/i;
		check(links.length === 1 && links[0].includes('rel="canonical" href="' + page + '"') &&
			!hidden.test(head), 'Tjek sidens adresse og synlighed. / Check the page address and visibility.');
	}
	return pages;
}

function readSmall(path) {
	let file;
	try {
		file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
	} catch (error) {
		if (error.code === 'ENOENT') return;
		throw error;
	}
	try {
		const found = fstatSync(file);
		check(found.isFile() && found.size <= 256, 'Tjek filerne. / Check the files.');
		return readFileSync(file, 'utf8');
	} finally {
		closeSync(file);
	}
}

async function login(account) {
	const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
	const aud = 'https://oauth2.googleapis.com/token';
	const iat = Math.floor(Date.now() / 1000);
	const scope = api + '/auth/siteverification ' + api + '/auth/webmasters';
	const claims = { iss: account.client_email, scope, aud, iat, exp: iat + 3600 };
	const data = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode(claims);
	const assertion = data + '.' + sign('RSA-SHA256', Buffer.from(data), account.private_key).toString('base64url');
	const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion });
	const { access_token } = JSON.parse(await request(aud, { method: 'POST', body }));
	check(typeof access_token === 'string' && access_token.length > 0, 'Tjek login. / Check the login.');
	return { authorization: 'Bearer ' + access_token, 'content-type': 'application/json' };
}

async function googleFile(name, key) {
	check(typeof name === 'string' && /^google[a-f0-9]{16}\.html$/.test(name), 'Ugyldigt filnavn. / Invalid filename.');
	const path = 'static/' + name;
	const proof = 'google-site-verification: ' + name;
	if (readSmall(path) === undefined) {
		writeFileSync(path, proof, { flag: 'wx' });
		console.log('Byg og udgiv siden igen med den nye Google-fil i static/. / Rebuild and publish the site with the new Google file in static/.');
		if (process.stdin.isTTY) {
			const prompt = createInterface({ input: process.stdin, output: process.stdout });
			try {
				await prompt.question('Tryk Enter, når siden er klar. / Press Enter when live.\n', { signal: deadline });
			} finally {
				prompt.close();
			}
		}
		// A new release may have changed the pages or closed the site.
		await livePages();
		check(await indexNowKey() === key, 'Ny nøgle. / Key changed.');
	}
	check(readSmall(path) === proof && await request(root + name) === proof, 'Tjek Google-filen. / Check the Google file.');
}

// Remember each successful submission separately. A failure at Google must not repeat a Bing notification.
function receipt(provider, ...values) {
	return '.registered/' + provider + '-' + hash('sha256', JSON.stringify([root, ...values]));
}

async function indexNowKey() {
	check(lstatSync('static').isDirectory(), 'Tjek static/. / Check static/.');
	const keys = readdirSync('static').filter((name) => /^[a-f0-9]{32}\.txt$/.test(name));
	check(keys.length === 1, 'Tjek IndexNow-nøglen. / Check the IndexNow key.');
	const key = keys[0].slice(0, -4);
	check(readSmall('static/' + keys[0]) === key && await request(root + keys[0]) === key, 'Forkert nøgle. / Wrong key.');
	return key;
}

let step = 'Hjemmeside / Website';
async function register() {
	const pages = await livePages();
	step = 'IndexNow';
	const key = await indexNowKey();
	mkdirSync('.registered', { recursive: true });
	check(lstatSync('.registered').isDirectory(), 'Tjek .registered/. / Check .registered/.');
	const bing = receipt('bing', key, pages);
	const { GOOGLE_SERVICE_ACCOUNT: credentials, GOOGLE_OWNER: owner } = process.env;
	let headers, google, name;
	if (credentials) {
		step = 'Google';
		check(credentials.length <= 16_384, 'Tjek GOOGLE_SERVICE_ACCOUNT. / Check GOOGLE_SERVICE_ACCOUNT.');
		const account = JSON.parse(credentials);
		check(typeof account.client_email === 'string' && typeof account.private_key === 'string', 'Tjek GOOGLE_SERVICE_ACCOUNT. / Check GOOGLE_SERVICE_ACCOUNT.');
		check(owner && owner.length <= 254 && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(owner) && owner.toLowerCase() !== account.client_email.toLowerCase(),
			'Angiv kundens GOOGLE_OWNER. / Set the customer’s GOOGLE_OWNER.');
		google = receipt('google', account.client_email, owner);
		name = readSmall(google);
		if (!name) {
			headers = await login(account);
			const body = JSON.stringify({ site, verificationMethod: 'FILE' });
			const file = JSON.parse(await request(verification + '/token', { method: 'POST', headers, body }));
			check(file.method === 'FILE', 'Tjek metoden. / Check the method.');
			name = file.token;
		}
		await googleFile(name, key);
	} else {
		console.log('GOOGLE_SERVICE_ACCOUNT mangler. Følg selv docs/REGISTER.md.\nGOOGLE_SERVICE_ACCOUNT is missing. Follow the customer steps in docs/REGISTER.md.');
	}

	step = 'Bing / IndexNow';
	if (readSmall(bing) === undefined) {
		const body = JSON.stringify({ host: new URL(root).host, key, urlList: pages });
		await request(indexNow, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body });
		writeFileSync(bing, '', { flag: 'wx' });
		console.log('Adresser sendt til Bing. / Addresses sent to Bing.');
	}
	if (headers) {
		step = 'Google';
		const body = JSON.stringify({ site, owners: [owner] });
		const resource = JSON.parse(await request(verification + '/webResource?verificationMethod=FILE', { method: 'POST', headers, body }));
		check(resource.site?.identifier === root && resource.site.type === 'SITE' && Array.isArray(resource.owners) && resource.owners.includes(owner),
			'Google har ikke bekræftet ejeren. / Google did not confirm the owner.');
		const property = api + '/webmasters/v3/sites/' + encodeURIComponent(root);
		await request(property, { method: 'PUT', headers });
		await request(property + '/sitemaps/' + encodeURIComponent(map), { method: 'PUT', headers });
		writeFileSync(google, name, { flag: 'wx' });
		console.log('Google har bekræftet ejeren og modtaget sidekortet. / Google confirmed the owner and received the sitemap.');
	}
}

try {
	await register();
} catch (error) {
	console.error(step + ' — ' + (error instanceof Problem ? error.message : 'Kunne ikke fortsætte. / Could not continue.'));
	process.exitCode = 1;
}
