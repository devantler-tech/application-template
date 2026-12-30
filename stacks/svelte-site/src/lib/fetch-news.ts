// Replaces news.json with the posts from an address, and the week in hours.json with the opening hours there, when all
// of them can be shown:
//   npm run news -- https://example.com/news
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hours as shownHours, hoursProblems, type Hours, type OtherDay, type Period } from './hours.ts';
import { languages, posts as shownPosts, type Post } from './site.ts';

const newsFile = fileURLToPath(new URL('news.json', import.meta.url));
const hoursFile = fileURLToPath(new URL('hours.json', import.meta.url));
const pictureFolder = fileURLToPath(new URL('../../static/nyheder/', import.meta.url));
// The name ends with the first 12 characters of the picture's SHA-256, so a picture with the same name is the same picture.
const fetchedPicture = /^[a-z0-9-]{1,200}-[0-9a-f]{12}\.jpg$/;
const maximumPicture = 200_000;
// Limit the whole feed, including every translation.
const maximumSize = 20_000_000;
// The site is built with a folder per post, and a folder's name has room for 255 characters.
const maximumAddress = 200;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, limit: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= limit;
// All times look the same, so the later one also comes later in the alphabet.
const isTime = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value);
const isDay = (value: unknown): value is string =>
	typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

/** The address of something that lies beside the posts. */
function below(address: string, name: string): URL {
	const place = new URL(address);
	place.pathname = `${place.pathname.replace(/\/+$/, '')}/${name}`;
	return place;
}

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
		const { picture, saved, texts: written } = entry;
		if (picture !== undefined && (typeof picture !== 'string' || !fetchedPicture.test(picture))) throw wrong('a picture with a name the site can\'t use');
		const read = (language: string) => {
			const text = isRecord(written) ? written[language] : undefined;
			if (!isRecord(text) || !isText(text.title, 60) || !isText(text.text, 20_000)) throw wrong(`no title and text in "${language}" that fit`);
			if (picture === undefined) return { title: text.title, text: text.text };
			if (!isText(text.picture, 300)) throw wrong(`no words in "${language}" for its picture`);
			return { title: text.title, text: text.text, picture: text.picture };
		};
		return { id: entry.id, date: entry.date, ...(isTime(saved) ? { saved } : {}), ...(picture === undefined ? {} : { picture: `/nyheder/${picture}` }), texts: Object.fromEntries(languages.map((language) => [language, read(language)])) as Post['texts'] };
	});
}

/** Fetches the posts, and tells the address how new the newest post is that the site shows already. */
export async function fetchPosts(address: string, shown: Pick<Post, 'id' | 'saved'>[]): Promise<Post[]> {
	const place = new URL(address);
	if (place.protocol !== 'https:') throw new Error('the address must start with https://');
	const newest = shown.flatMap(({ saved }) => saved ?? []).toSorted().at(-1);
	if (newest !== undefined) place.searchParams.set('shown', newest);
	const answer = await fetch(place, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
	if (!answer.ok) throw new Error(`the address answered ${answer.status}`);
	const body = await answer.text();
	if (body.length > maximumSize) throw new Error('the answer is too large');
	return readPosts(JSON.parse(body));
}

/** Reads the periods of one day. */
function readPeriods(periods: unknown): Period[] {
	if (!Array.isArray(periods)) throw new Error('a day of the opening hours is not a list');
	return periods.map((period: unknown) => {
		if (!isRecord(period) || !isText(period.start, 5) || !isText(period.end, 5)) throw new Error('the opening hours have a period without a start and an end');
		return { start: period.start, end: period.end };
	});
}

/** Reads the days with other hours than usual, and keeps the reasons the site can show. */
function readOtherDays(days: unknown): OtherDay[] {
	if (!Array.isArray(days)) throw new Error('the days with other opening hours are not a list');
	return days.map((day: unknown) => {
		if (!isRecord(day) || !isText(day.date, 10)) throw new Error('a day with other opening hours has no date');
		const { texts } = day;
		const reason = (language: string) => (isRecord(texts) && typeof texts[language] === 'string' ? texts[language] : '');
		return { date: day.date, periods: readPeriods(day.periods), texts: Object.fromEntries(languages.map((language) => [language, reason(language)])) as OtherDay['texts'] };
	});
}

/** Fetches the opening hours. The site keeps its own week and its own other days until the address has them. */
export async function fetchHours(address: string, shown: Hours): Promise<Hours> {
	const answer = await fetch(below(address, 'hours'), { redirect: 'error', signal: AbortSignal.timeout(30_000) });
	if (answer.status === 404) return shown;
	if (!answer.ok) throw new Error(`the opening hours answered ${answer.status}`);
	const given: unknown = await answer.json();
	if (!isRecord(given) || !Array.isArray(given.week)) throw new Error('the opening hours have no week');
	if (given.week.length === 0) return shown;
	const hours = { week: given.week.map(readPeriods), days: given.days === undefined ? shown.days : readOtherDays(given.days) };
	const problems = hoursProblems(hours);
	if (problems.length > 0) throw new Error(`the opening hours are wrong: ${problems.join(', ')}`);
	return hours;
}

/** Fetches the pictures that are not in the folder yet, and then removes the fetched ones that no post has any more. */
export async function fetchPictures(address: string, posts: Post[], folder: string): Promise<void> {
	const wanted = new Set(posts.flatMap(({ picture }) => (picture ? [picture.slice('/nyheder/'.length)] : [])));
	const fetched = new Map<string, Buffer>();
	for (const name of wanted) {
		if (existsSync(join(folder, name))) continue;
		const answer = await fetch(below(address, name), { redirect: 'error', signal: AbortSignal.timeout(30_000) });
		if (!answer.ok) throw new Error(`the picture ${name} answered ${answer.status}`);
		const picture = Buffer.from(await answer.arrayBuffer());
		if (picture.length > maximumPicture || !picture.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
			throw new Error(`${name} is not a JPEG of ${maximumPicture / 1000} kB at most`);
		}
		if (createHash('sha256').update(picture).digest('hex').slice(0, 12) !== name.slice(-16, -4)) throw new Error(`${name} is damaged, because its name doesn't fit it`);
		fetched.set(name, picture);
	}
	// Nothing changes on the site until every picture is there.
	if (fetched.size > 0) mkdirSync(folder, { recursive: true });
	for (const [name, picture] of fetched) writeFileSync(join(folder, name), picture);
	if (!existsSync(folder)) return;
	for (const name of readdirSync(folder)) if (fetchedPicture.test(name) && !wanted.has(name)) rmSync(join(folder, name));
}

if (import.meta.main) {
	const address = process.argv[2] ?? '';
	const posts = await fetchPosts(address, shownPosts);
	const hours = await fetchHours(address, shownHours);
	await fetchPictures(address, posts, pictureFolder);
	writeFileSync(newsFile, JSON.stringify(posts, null, '\t') + '\n');
	// The file keeps the look its author gave it until the hours are others.
	if (JSON.stringify(hours) !== JSON.stringify(shownHours)) writeFileSync(hoursFile, JSON.stringify(hours, null, '\t') + '\n');
	console.log(`news.json has ${posts.length} posts`);
}
