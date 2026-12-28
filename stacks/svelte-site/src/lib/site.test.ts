import { describe, expect, it } from 'vitest';
import { absolute, findPage, languages, pageIds, pages, siteUrl } from './site.js';

const texts = pageIds.flatMap((id) => languages.map((language) => ({ id, language, ...pages[id][language] })));

describe('pages', () => {
	it.each(texts)('$path can be found and fits in a search result', ({ id, language, path, title, description }) => {
		expect(path).toMatch(/^\/([a-z0-9-]+\/)*$/);
		expect(findPage(path)).toEqual({ id, language });
		expect(title.length).toBeLessThanOrEqual(60);
		expect(description.length).toBeGreaterThanOrEqual(50);
		expect(description.length).toBeLessThanOrEqual(160);
	});

	it.each(['path', 'title', 'description'] as const)('have a %s of their own', (name) => {
		expect(new Set(texts.map((text) => text[name])).size).toBe(texts.length);
	});

	it('are not found at an unknown address', () => {
		expect(findPage('/unknown/')).toBeUndefined();
	});

	it('get their full address from the site address', () => {
		expect(absolute('/en/')).toBe(siteUrl + '/en/');
	});
});
