// Makes the pictures a website needs, with the browser that the tests use:
//   npm run photo -- <file> <name>   a photo that is light enough, in static/<name>.jpg
//   npm run share -- [file]          the picture shown when somebody shares a link, in static/del.jpg
//   npm run look                     a picture of every page on a phone and a computer, in look/
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { languages, pages, siteName, sitePages } from './site.ts';

const address = 'http://127.0.0.1:4173';
// Two photos on a page, or one in a post, stay within the limits that the tests check.
const photo = { bytes: 130_000, side: 1_200 };
const share = { width: 1200, height: 630 };
const usage = 'use: npm run photo -- <file> <name>, npm run share -- [file] or npm run look';

/** Draws the photo again as a JPEG. That turns it the right way up, and leaves out where and when it was taken. */
async function lighten(page: Page, file: string, side: number, bytes: number): Promise<{ picture: Buffer; size: string }> {
	await page.setContent('<input type="file">');
	await page.locator('input').setInputFiles(file);
	const drawn = await page.locator('input').evaluate(
		async (input: HTMLInputElement, limits) => {
			const picture = await createImageBitmap(input.files?.[0] as File, { imageOrientation: 'from-image' }).catch(() => undefined);
			if (!picture) return undefined;
			for (let side = limits.side; side >= 400; side *= 0.85) {
				const scale = Math.min(1, side / Math.max(picture.width, picture.height));
				const canvas = document.createElement('canvas');
				canvas.width = Math.round(picture.width * scale);
				canvas.height = Math.round(picture.height * scale);
				const context = canvas.getContext('2d') as CanvasRenderingContext2D;
				context.imageSmoothingQuality = 'high';
				// A JPEG can't be see-through.
				context.fillStyle = '#fff';
				context.fillRect(0, 0, canvas.width, canvas.height);
				context.drawImage(picture, 0, 0, canvas.width, canvas.height);
				for (const quality of [0.82, 0.74, 0.66]) {
					const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
					if (data.length * 0.75 <= limits.bytes) return { data, size: `width="${canvas.width}" height="${canvas.height}"` };
				}
			}
			return undefined;
		},
		{ side, bytes }
	);
	if (drawn === undefined) throw new Error(`${file} is not a picture the browser can read`);
	return { picture: Buffer.from(drawn.data, 'base64'), size: drawn.size };
}

/** Starts the finished site, and stops it again afterwards. */
async function withSite(work: () => Promise<void>) {
	const answers = () => fetch(address).then(() => true, () => false);
	if (await answers()) throw new Error('something else already runs on port 4173');
	const server: ChildProcess = spawn('npm', ['run', 'serve:test'], { stdio: 'ignore', detached: true });
	try {
		for (let attempt = 0; !(await answers()); attempt++) {
			if (attempt === 60 || server.exitCode !== null) throw new Error('the site did not start: run npm run build first');
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
		await work();
	} finally {
		// npm starts the server as a child of its own, so the whole group has to stop.
		if (server.pid && server.exitCode === null) process.kill(-server.pid);
	}
}

async function makePhoto(browser: Browser, file: string, name: string) {
	if (!/^([a-z0-9-]+\/)?[a-z0-9-]+$/.test(name)) throw new Error('write the name with small letters a to z, numbers and hyphens, such as front or nyheder/sommer');
	const target = `static/${name}.jpg`;
	const { picture, size } = await lighten(await browser.newPage(), file, photo.side, photo.bytes);
	mkdirSync(dirname(target), { recursive: true });
	writeFileSync(target, picture);
	console.log(`${target}: ${Math.ceil(picture.length / 1000)} kB. Use it as <img src="/${name}.jpg" ${size} alt="What it shows" />`);
}

/** The site's name and the front page's heading in the site's own colours, beside a photo if there is one. */
async function makeShare(browser: Browser, file?: string) {
	const page = await browser.newPage({ viewport: share });
	const background = file && `data:image/jpeg;base64,${(await lighten(page, file, photo.side, photo.bytes)).picture.toString('base64')}`;
	await page.goto(address + pages.front[languages[0]].path);
	const site = await page.locator('h1').evaluate((heading: HTMLElement) => {
		const { fontFamily } = getComputedStyle(heading);
		return { heading: heading.innerText, font: fontFamily, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent') };
	});
	// An empty page, because the site itself may refuse pictures from anywhere else.
	await page.goto('about:blank');
	await page.evaluate(
		({ background, heading, font, accent, siteName }) => {
			const make = (tag: string, style: string, text = '') => {
				const element = document.createElement(tag);
				element.style.cssText = style;
				element.textContent = text;
				return element;
			};
			const words = make('div', 'display:flex;flex-direction:column;justify-content:center;gap:32px;min-width:0;padding:56px;overflow-wrap:anywhere');
			const title = make('div', 'font-weight:700;line-height:1.1;text-wrap:balance', heading);
			words.append(make('div', 'font-size:36px;font-weight:700', siteName), title);
			const card = make('div', `position:fixed;inset:0;display:grid;grid-template-columns:${background ? '1fr 1fr' : '1fr'};background:${accent || '#222'};color:#fff;font-family:${font};box-sizing:border-box`);
			card.append(words);
			if (background) card.append(make('div', `background:url(${background}) center/cover`));
			document.body.replaceChildren(card);
			// The largest letters that leave room for every word.
			for (let size = 80; size >= 36; size -= 4) {
				title.style.fontSize = `${size}px`;
				if (words.scrollHeight <= innerHeight && title.scrollWidth <= title.clientWidth) break;
			}
		},
		{ background, ...site, siteName }
	);
	await page.screenshot({ path: 'static/del.jpg', type: 'jpeg', quality: 82 });
	console.log("static/del.jpg: name it in shareImage in src/lib/site.ts as '/del.jpg'.");
}

async function takePictures(browser: Browser) {
	rmSync('look', { recursive: true, force: true });
	mkdirSync('look');
	const rows: string[] = [];
	for (const { texts } of sitePages) {
		for (const language of languages) {
			const { path } = texts[language];
			const name = path.replaceAll('/', '_');
			for (const [device, width, height] of [['phone', 390, 844], ['computer', 1440, 900]] as const) {
				const page = await browser.newPage({ viewport: { width, height } });
				await page.goto(address + path, { waitUntil: 'networkidle' });
				await page.screenshot({ path: `look/${device}${name}.png`, fullPage: true });
				await page.close();
			}
			rows.push(`<h2>${path}</h2><img src="phone${name}.png" width="260" alt="On a phone"> <img src="computer${name}.png" width="860" alt="On a computer">`);
		}
	}
	writeFileSync('look/index.html', `<!doctype html><meta charset="utf-8"><title>Every page</title><style>body{background:#ddd;font-family:system-ui}img{vertical-align:top}</style>${rows.join('\n')}`);
	console.log(`look/index.html: ${rows.length} pages, on a phone and on a computer.`);
}

const [command, ...values] = process.argv.slice(2);
const browser = await chromium.launch();
try {
	if (command === 'photo' && values.length === 2) await makePhoto(browser, values[0], values[1]);
	else if (command === 'share' && values.length <= 1) await withSite(() => makeShare(browser, values[0]));
	else if (command === 'look' && values.length === 0) await withSite(() => takePictures(browser));
	else throw new Error(usage);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
} finally {
	await browser.close();
}
