import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchHours, fetchPictures, fetchPosts, readPosts } from './fetch-news.js';

// These tests need two languages, also on a site that is published in one.
vi.mock('./site.js', async (original) => ({ ...(await original<object>()), languages: ['da', 'en'] }));

const post = {
	id: 'vi-aabner',
	date: '2027-01-05',
	texts: { da: { title: 'Vi åbner', text: 'Første afsnit.\n\nAndet afsnit.' }, en: { title: 'We open', text: 'One <b>paragraph</b>.' } }
};
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const nameOf = (picture: Buffer) => `vi-aabner-${createHash('sha256').update(picture).digest('hex').slice(0, 12)}.jpg`;
const pictureName = nameOf(jpeg);
const illustrated = {
	...post,
	picture: pictureName,
	texts: { da: { ...post.texts.da, picture: 'Butikken set fra gaden' }, en: { ...post.texts.en, picture: 'The shop from the street' } }
};
const withText = (text: object) => ({ ...post, texts: { ...post.texts, en: text } });

describe('the fetched posts', () => {
	it('are kept as they are written, without anything else in the list', () => {
		const extra = { ...post, author: 'Somebody', texts: { ...post.texts, de: { title: 'Wir öffnen', text: 'Ein Absatz.' } } };
		expect(readPosts([extra])).toEqual([post]);
		expect(readPosts([])).toEqual([]);
	});

	it('show their picture from the site itself', () => {
		expect(readPosts([illustrated])).toEqual([{ ...illustrated, picture: `/nyheder/${pictureName}` }]);
	});

	it('keep when they were changed, when it is a time', () => {
		expect(readPosts([{ ...post, saved: '2027-01-05T09:00:00.000001Z' }])).toEqual([{ ...post, saved: '2027-01-05T09:00:00.000001Z' }]);
		expect(readPosts([{ ...post, saved: 'today' }])).toEqual([post]);
	});

	it.each([
		['an answer that is not a list', { posts: [post] }],
		['an address that leaves the news', [{ ...post, id: '../privatliv' }]],
		['an address too long for a folder', [{ ...post, id: 'a'.repeat(201) }]],
		['the same address twice', [post, post]],
		['a day that does not exist', [{ ...post, date: '2027-02-30' }]],
		['a missing language', [{ ...post, texts: { da: post.texts.da } }]],
		['a picture from another website', [{ ...illustrated, picture: 'https://example.com/a-0123456789ab.jpg' }]],
		['a picture that leaves the folder', [{ ...illustrated, picture: '../a-0123456789ab.jpg' }]],
		['a picture without words in a language', [{ ...illustrated, texts: { ...illustrated.texts, en: post.texts.en } }]],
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
		await expect(fetchPosts('https://example.com/news', [])).resolves.toEqual([post]);
	});

	it('is told which version of the news the site shows', async () => {
		const [older, newer] = ['2027-01-05T09:00:00.000001Z', '2027-01-05T10:00:00.000000Z'];
		answerWith('[]');
		await fetchPosts('https://example.com/news?key=1', [{ ...post, saved: newer }, { ...post, saved: older }, post]);
		await fetchPosts('https://example.com/news', [post]);
		expect(vi.mocked(fetch).mock.calls.map(([address]) => String(address))).toEqual([
			'https://example.com/news?key=1&shown=2027-01-05T10%3A00%3A00.000000Z',
			'https://example.com/news'
		]);
	});

	it('gives nothing when it is closed, broken or not encrypted', async () => {
		answerWith('[]', 404);
		await expect(fetchPosts('https://example.com/news', [])).rejects.toThrow('404');
		answerWith('<html></html>');
		await expect(fetchPosts('https://example.com/news', [])).rejects.toThrow();
		answerWith('[]');
		await expect(fetchPosts('http://example.com/news', [])).rejects.toThrow('https');
	});
});

describe('the opening hours', () => {
	const week = [[{ start: '09:00', end: '12:00' }, { start: '13:00', end: '24:00' }], [], [], [], [], [], []];
	const own = { week: [[], [], [], [], [], [], [{ start: '10:00', end: '14:00' }]], days: [{ date: '2027-12-24', periods: [], texts: { da: 'Juleaften', en: 'Christmas Eve' } }] };
	afterEach(() => vi.unstubAllGlobals());
	const answerWith = (body: string, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));

	it('replace the week, and keep the days the site has itself', async () => {
		answerWith(JSON.stringify({ week, note: 'extra' }));
		await expect(fetchHours('https://example.com/news/?key=1', own)).resolves.toEqual({ week, days: own.days });
		expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe('https://example.com/news/hours?key=1');
	});

	it('replace the other days too, once the address has them', async () => {
		const [day] = own.days;
		const other = { date: '2027-06-05', periods: [{ start: '09:00', end: '12:00' }], texts: { da: 'Grundlovsdag', en: 'Constitution Day' } };
		answerWith(JSON.stringify({ week, days: [day, { ...other, texts: { ...other.texts, de: 'Verfassungstag' } }] }));
		await expect(fetchHours('https://example.com/news', own)).resolves.toEqual({ week, days: [day, other] });
		answerWith(JSON.stringify({ week, days: [] }));
		await expect(fetchHours('https://example.com/news', own)).resolves.toEqual({ week, days: [] });
	});

	it.each([
		['the address has none', 'not found', 404],
		['nobody has written a week yet', '{"week":[]}', 200]
	])('stay as they are when %s', async (_, body, status) => {
		answerWith(body, status);
		await expect(fetchHours('https://example.com/news', own)).resolves.toBe(own);
	});

	it.each([
		['an address that fails', '', 500, '500'],
		['an answer without a week', '[]', 200, 'no week'],
		['six days', JSON.stringify({ week: week.slice(1) }), 200, 'all seven days'],
		['a day that is not a list', JSON.stringify({ week: [null, ...week.slice(1)] }), 200, 'not a list'],
		['a period without an end', JSON.stringify({ week: [[{ start: '09:00' }], ...week.slice(1)] }), 200, 'without a start and an end'],
		['an end before its start', JSON.stringify({ week: [[{ start: '12:00', end: '09:00' }], ...week.slice(1)] }), 200, 'not before'],
		['other days that are not a list', JSON.stringify({ week, days: {} }), 200, 'not a list'],
		['another day without a date', JSON.stringify({ week, days: [{ periods: [] }] }), 200, 'no date'],
		['another day without a reason', JSON.stringify({ week, days: [{ ...own.days[0], texts: { da: 'Juleaften' } }] }), 200, 'say why']
	])('are refused with %s', async (_, body, status, problem) => {
		answerWith(body, status);
		await expect(fetchHours('https://example.com/news', own)).rejects.toThrow(problem);
	});
});

describe('the pictures', () => {
	const posts = readPosts([illustrated]);
	const other = Buffer.from('<svg></svg>');
	const heavy = Buffer.concat([jpeg, Buffer.alloc(200_000)]);
	let folder: string;
	beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'pictures-'))));
	afterEach(() => vi.unstubAllGlobals());
	const answerWith = (body: Buffer, status = 200) => {
		const answer = vi.fn<(address: URL) => Promise<Response>>(async () => new Response(new Uint8Array(body), { status }));
		vi.stubGlobal('fetch', answer);
		return answer;
	};

	it('are fetched once, and removed with their post', async () => {
		writeFileSync(join(folder, 'own.jpg'), jpeg);
		writeFileSync(join(folder, 'old-ba9876543210.jpg'), jpeg);
		const answer = answerWith(jpeg);
		await fetchPictures('https://example.com/news/?key=1', posts, folder);
		await fetchPictures('https://example.com/news/?key=1', posts, folder);
		expect(answer.mock.calls.map(([address]) => address.href)).toEqual([`https://example.com/news/${pictureName}?key=1`]);
		expect(readFileSync(join(folder, pictureName))).toEqual(jpeg);
		expect(readdirSync(folder).toSorted()).toEqual(['own.jpg', pictureName]);
		await fetchPictures('https://example.com/news', [], folder);
		expect(readdirSync(folder)).toEqual(['own.jpg']);
	});

	it.each([
		['is missing', jpeg, 404, pictureName],
		['is something else', other, 200, nameOf(other)],
		['is too heavy', heavy, 200, nameOf(heavy)],
		['stopped halfway', jpeg.subarray(0, 5), 200, pictureName]
	])('leave the folder as it was when one %s', async (_, body, status, name) => {
		writeFileSync(join(folder, 'old-ba9876543210.jpg'), jpeg);
		answerWith(body, status);
		await expect(fetchPictures('https://example.com/news', readPosts([{ ...illustrated, picture: name }]), folder)).rejects.toThrow(name);
		expect(readdirSync(folder)).toEqual(['old-ba9876543210.jpg']);
	});
});
