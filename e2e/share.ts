import { expect, test } from '@playwright/test';
import { languages, pages, shareImage, siteName } from '../src/lib/site';

// `npm run share`: the picture shown when somebody shares a link, from the name, heading, photo and colours of the front page.
const picture = '/share.jpg';
const style = `
	#share { position: fixed; inset: 0; display: flex; background: var(--accent); color: var(--paper); }
	#share div { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 32px; padding: 56px; }
	#share p { margin: 0; font-size: 36px; font-weight: 700; line-height: 1.2; }
	#share h1 { margin: 0; color: inherit; line-height: 1.1; overflow-wrap: normal; }
	#share img { flex: 1; width: 50%; height: 100%; max-width: none; margin: 0; border-radius: 0; object-fit: cover; }
`;

test('the picture for sharing', async ({ browser, baseURL }) => {
	// The site's own rules about where styles come from would refuse the ones above.
	const page = await browser.newPage({ baseURL, viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, bypassCSP: true });
	await page.goto(pages.front[languages[0]].path, { waitUntil: 'networkidle' });
	for (const colour of ['--accent', '--paper']) {
		const value = await page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name), colour);
		expect(value, `src/app.css has no colour named ${colour}`).not.toBe('');
	}
	expect(await page.locator('main h1').allInnerTexts(), 'the front page needs one heading').toEqual([expect.stringMatching(/\S/)]);
	if ((await page.locator('main img').count()) === 0) {
		console.log('The front page has no photo, so the picture shows only the name and the heading.');
	}

	await page.addStyleTag({ content: style });
	const fits = await page.evaluate(async (siteName) => {
		const heading = document.querySelector('main h1') as HTMLElement;
		const photo = document.querySelector<HTMLImageElement>('main img');
		const card = document.createElement('div');
		const words = document.createElement('div');
		const name = document.createElement('p');
		card.id = 'share';
		name.textContent = siteName;
		words.append(name, heading);
		card.append(words);
		if (photo) {
			photo.loading = 'eager';
			card.append(photo);
		}
		document.body.replaceChildren(card);
		await photo?.decode().catch(() => {
			throw new Error(`The front page has a photo that can't be shown: ${photo.src}`);
		});
		// The largest letters that leave room for every word.
		for (let size = 80; size >= 28; size -= 4) {
			heading.style.fontSize = `${size}px`;
			if (words.scrollHeight <= innerHeight && heading.scrollWidth <= heading.clientWidth) return true;
		}
		return false;
	}, siteName);
	expect(fits, 'the heading is too long for the picture').toBe(true);
	await page.screenshot({ path: `static${picture}`, type: 'jpeg', quality: 85 });
	console.log(`Made static${picture}.${shareImage === picture ? '' : ` Now set shareImage to '${picture}' in src/lib/site.ts.`}`);
});
