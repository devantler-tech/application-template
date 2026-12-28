// Replaces news.json with the posts from an address, when every one of them can be shown:
//   npm run news -- https://example.com/news
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { languages, type Post } from './site.ts';

const newsFile = fileURLToPath(new URL('news.json', import.meta.url));
// 200 long posts in two languages, with room to spare.
const maximumSize = 20_000_000;
// The site is built with a folder per post, and a folder's name has room for 255 characters.
const maximumAddress = 200;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, limit: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= limit;
const isDay = (value: unknown): value is string =>
	typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

/** Reads a fetched list, and keeps only what a post has. One wrong post refuses the whole list. */
export function readPosts(list: unknown): Post[] {
	if (!Array.isArray(list)) throw new Error('the answer is not a list of posts');
	const taken = new Set<string>();
	return list.map((entry: unknown, index) => {
		const wrong = (what: string) => new Error(`post ${index + 1} has ${what}`);
		if (!isRecord(entry) || !isText(entry.id, maximumAddress) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.id)) throw wrong('no address the site can use');
		if (taken.has(entry.id)) throw wrong('the same address as another post');
		taken.add(entry.id);
		if (!isDay(entry.date)) throw wrong('no real date');
		const written = entry.texts;
		const read = (language: string) => {
			const text = isRecord(written) ? written[language] : undefined;
			if (!isRecord(text) || !isText(text.title, 60) || !isText(text.text, 20_000)) throw wrong(`no title and text in "${language}" that fit`);
			return { title: text.title, text: text.text };
		};
		return { id: entry.id, date: entry.date, texts: Object.fromEntries(languages.map((language) => [language, read(language)])) as Post['texts'] };
	});
}

export async function fetchPosts(address: string): Promise<Post[]> {
	if (new URL(address).protocol !== 'https:') throw new Error('the address must start with https://');
	const answer = await fetch(address, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
	if (!answer.ok) throw new Error(`the address answered ${answer.status}`);
	const body = await answer.text();
	if (body.length > maximumSize) throw new Error('the answer is too large');
	return readPosts(JSON.parse(body));
}

if (import.meta.main) {
	const posts = await fetchPosts(process.argv[2] ?? '');
	writeFileSync(newsFile, JSON.stringify(posts, null, '\t') + '\n');
	console.log(`news.json has ${posts.length} posts`);
}
