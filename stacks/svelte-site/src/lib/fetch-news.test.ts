import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPosts, readPosts } from './fetch-news.js';

const post = {
	id: 'vi-aabner',
	date: '2027-01-05',
	texts: { da: { title: 'Vi åbner', text: 'Første afsnit.\n\nAndet afsnit.' }, en: { title: 'We open', text: 'One <b>paragraph</b>.' } }
};
const withText = (text: object) => ({ ...post, texts: { ...post.texts, en: text } });

describe('the fetched posts', () => {
	it('are kept as they are written, without anything else in the list', () => {
		const extra = { ...post, picture: 'https://example.com/a.png', texts: { ...post.texts, de: { title: 'Wir öffnen', text: 'Ein Absatz.' } } };
		expect(readPosts([extra])).toEqual([post]);
		expect(readPosts([])).toEqual([]);
	});

	it.each([
		['an answer that is not a list', { posts: [post] }],
		['an address that leaves the news', [{ ...post, id: '../privatliv' }]],
		['an address too long for a folder', [{ ...post, id: 'a'.repeat(201) }]],
		['the same address twice', [post, post]],
		['a day that does not exist', [{ ...post, date: '2027-02-30' }]],
		['a missing language', [{ ...post, texts: { da: post.texts.da } }]],
		['an empty text', [withText({ title: 'We open', text: ' ' })]],
		['a title that is too long', [withText({ title: 'a'.repeat(61), text: 'One paragraph.' })]]
	])('are all refused with %s', (_, list) => {
		expect(() => readPosts(list)).toThrow();
	});
});

describe('the address', () => {
	afterEach(() => vi.unstubAllGlobals());
	const answerWith = (body: string, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));

	it('gives the posts', async () => {
		answerWith(JSON.stringify([post]));
		await expect(fetchPosts('https://example.com/news')).resolves.toEqual([post]);
	});

	it('gives nothing when it is closed, broken or not encrypted', async () => {
		answerWith('[]', 404);
		await expect(fetchPosts('https://example.com/news')).rejects.toThrow('404');
		answerWith('<html></html>');
		await expect(fetchPosts('https://example.com/news')).rejects.toThrow();
		answerWith('[]');
		await expect(fetchPosts('http://example.com/news')).rejects.toThrow('https');
	});
});
