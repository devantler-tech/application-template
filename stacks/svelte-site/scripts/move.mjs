import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { encodePhoto } from './photo.mjs';
import { reader } from './read-site.mjs';

const maxPages = 50;
const maxPhotos = 100;
const maxText = 2_000_000;
const maxPhoto = 20_000_000;
// A page often links to a larger photo. It is not a page, and nobody needs its old address.
const media = /\.(avif|gif|ico|jpe?g|mp3|mp4|png|svg|webm|webp)$/i;

// An old page is often not UTF-8. Reading it as UTF-8 would lose æ, ø and å for good.
function decode(body, charset) {
	const named = charset ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(body.toString('latin1', 0, 1024))?.[1];
	try {
		return new TextDecoder(named ?? 'utf-8', { fatal: !named }).decode(body);
	} catch {
		// Nothing named, or a name that doesn't exist. This is what browsers fall back to in Denmark.
		return new TextDecoder('windows-1252').decode(body);
	}
}

// Run only our own code in a blank, offline tab. Never put the old document in the tab.
function extract(source) {
	const doc = new DOMParser().parseFromString(source, 'text/html');
	const words = (text) => text?.replace(/\s+/g, ' ').trim() ?? '';
	for (const item of doc.querySelectorAll(`script, style, noscript, template, iframe, object, embed, svg, canvas, form,
		[hidden], [aria-hidden=true], [role=dialog], dialog, [id*="cookie" i], [class*="cookie" i],
		[id*="consent" i], [class*="consent" i], [class*="tracking" i]`)) item.remove();

	// Menus can lead to pages even though their words don't belong in the draft.
	const links = [...doc.querySelectorAll('a[href]:not([download])')].map((link) => link.getAttribute('href'));
	const content = doc.querySelector('main, [role=main]') ?? doc.body;
	const all = (selector) => [...content.querySelectorAll(selector)];
	for (const item of all('nav, menu, .menu, #menu, footer, .footer, #footer, [role=navigation], [role=contentinfo]')) item.remove();
	const photos = all('img[src]').filter((img) => !['0', '1'].some((size) =>
		img.getAttribute('width') === size || img.getAttribute('height') === size
	)).map((img) => img.getAttribute('src'));
	const headings = all('h1,h2,h3,h4,h5,h6').map((heading) => {
		const text = words(heading.textContent);
		heading.replaceWith('\n');
		return text;
	});
	for (const block of all('p, br, li, div, section, article, tr, td, blockquote')) {
		block.before('\n');
		block.after('\n');
	}
	return {
		title: words(doc.title),
		description: words(doc.querySelector('meta[name=description i]')?.content),
		headings, links, photos,
		text: content.textContent.split('\n').map(words).filter(Boolean).join('\n')
	};
}

async function sitemap(page, read, start) {
	try {
		const { body } = await read(new URL('/sitemap.xml', start), maxText);
		return await page.evaluate((source) => {
			if (/<!DOCTYPE/i.test(source)) return [];
			const xml = new DOMParser().parseFromString(source, 'application/xml');
			if (xml.querySelector('parsererror')) return [];
			return [...xml.querySelectorAll('urlset > url > loc')].map((loc) => loc.textContent.trim());
		}, body.toString());
	} catch (error) {
		console.warn(`No sitemap. ${error.message}`);
		return [];
	}
}

function local(value, base) {
	const url = value && URL.parse(value, base);
	if (!url || url.origin !== base.origin || url.protocol !== base.protocol || url.username || url.password) return;
	url.hash = '';
	return url;
}

export async function move(start, root = '.') {
	const read = reader(start);
	const folder = join(root, 'move');
	// Only create a fresh directory. Even a dangling link or a previous draft must stop us.
	await mkdir(folder, { mode: 0o700 });
	const write = (name, data) => writeFile(join(folder, name), data, { flag: 'wx' });
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({ offline: true });
		const pages = new Set();
		let more = false;
		const addresses = new Set();
		const photos = new Map();

		async function savePhoto(photo, name) {
			let result;
			try {
				const { body } = await read(photo, maxPhoto);
				result = await encodePhoto(body, page);
			} catch (error) {
				console.warn(`${photo.href} — ${error.message}`);
				return;
			}
			if (result.width <= 1 || result.height <= 1) return;
			await write(name, Buffer.from(result.bytes));
			return name;
		}

		function add(links, base) {
			for (const link of links) {
				const url = local(link, base);
				if (!url || media.test(url.pathname) || pages.has(url.href)) continue;
				if (pages.size === maxPages) {
					more = true;
					break;
				}
				pages.add(url.href);
			}
		}

		add(await sitemap(page, read, start), start);
		const followLinks = !pages.size;
		if (followLinks) add([start.href], start);

		let count = 0;
		for (const href of pages) {
			const source = new URL(href);
			let answer;
			try {
				answer = await read(source, maxText, addresses);
				if (!answer) continue;
				if (!['text/html', 'application/xhtml+xml'].includes(answer.type)) throw new Error('Expected an HTML page.');
			} catch (error) {
				console.warn(`${href} — ${error.message}`);
				continue;
			}
			const { body, url, charset } = answer;
			const draft = await page.evaluate(extract, decode(body, charset));
			if (followLinks) add(draft.links, url);
			const files = new Set();
			for (const src of draft.photos) {
				const photo = local(src, url);
				if (!photo) continue;
				if (!photos.has(photo.href)) {
					if (photos.size === maxPhotos) {
						console.warn(`Stopped at ${maxPhotos} photos. There are more.`);
						break;
					}
					const name = `photo-${photos.size + 1}.webp`;
					photos.set(photo.href, await savePhoto(photo, name));
				}
				if (photos.get(photo.href)) files.add(photos.get(photo.href));
			}

			if (!draft.text) console.warn(`${href} has no body text.`);
			await write(`page-${++count}.txt`, [
				url.href, 'Title', draft.title, 'Description', draft.description,
				'Headings', ...draft.headings, 'Text', draft.text, 'Photos', ...files, ''
			].join('\n'));
		}

		if (more) console.warn(`Stopped at ${maxPages} pages. There are more.`);
		const list = [...addresses].map((from) => ({ from, to: '' }));
		await write('redirects.json', JSON.stringify(list, null, 2) + '\n');
		if (!count) throw new Error('Could not read any pages.');
		console.log(`Pages in move/ — ${count}. Fill in move/redirects.json.`);
	} finally {
		await browser.close();
	}
}

if (import.meta.main) {
	try {
		const start = URL.parse(process.argv[2]);
		if (!start || process.argv.length !== 3) throw new Error('Usage: npm run move -- https://old-website.example');
		await move(start);
	} catch (error) {
		console.error(error.code === 'EEXIST' ? 'move already exists. Keep the previous draft somewhere safe first.' : error.message);
		process.exitCode = 1;
	}
}
