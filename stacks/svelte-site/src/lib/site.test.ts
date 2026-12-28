import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { absolute, findPage, languages, posts, sitePages, siteUrl } from './site.js';

const texts = sitePages.flatMap(({ id, post, texts }) => languages.map((language) => ({ id, post, language, ...texts[language] })));
const pageTexts = texts.filter(({ post }) => !post);

describe('pages', () => {
	it.each(texts)('$path can be found and fits in a search result', ({ id, post, language, path, title, description }) => {
		expect(path).toMatch(/^\/([a-z0-9-]+\/)*$/);
		expect(findPage(path)).toMatchObject({ id, language });
		expect(findPage(path)?.post).toBe(post);
		expect(title.length).toBeLessThanOrEqual(60);
		// A short post is fine as it is.
		expect(description.length).toBeGreaterThanOrEqual(post ? 1 : 50);
		expect(description.length).toBeLessThanOrEqual(160);
	});

	it('have an address, a title and a description of their own', () => {
		expect(new Set(texts.map(({ path }) => path)).size).toBe(texts.length);
		expect(new Set(pageTexts.map(({ title }) => title)).size).toBe(pageTexts.length);
		expect(new Set(pageTexts.map(({ description }) => description)).size).toBe(pageTexts.length);
	});

	it('are not found at an unknown address', () => {
		expect(findPage('/unknown/')).toBeUndefined();
	});

	it('get their full address from the site address', () => {
		expect(absolute('/en/')).toBe(siteUrl + '/en/');
	});
});

describe('the posts in news.json', () => {
	it('have a real date, and a picture that is light and described', () => {
		for (const { id, date, picture, texts } of posts) {
			expect(new Date(date).toISOString().slice(0, 10), id).toBe(date);
			if (!picture) continue;
			expect(picture, id).toMatch(/^\/nyheder\/[a-z0-9-]+\.(jpg|png|webp)$/);
			expect(statSync(`static${picture}`).size, `the picture of ${id} is too heavy`).toBeLessThanOrEqual(200_000);
			for (const language of languages) expect(texts[language].picture, `${id} has no words for its picture`).toBeTruthy();
		}
	});
});
