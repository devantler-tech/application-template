// The first language lives at /. Remove 'en' for a site in Danish only.
export const languages = ['da', 'en'] as const;
export type Language = (typeof languages)[number];

export function byLanguage<T>(get: (language: Language) => T) {
	return Object.fromEntries(languages.map((language) => [language, get(language)])) as Record<Language, T>;
}

// Vite bundles the files for the server. News, redirects and Playwright also run directly in Node.
const files = import.meta.env ? import.meta.glob('./text/*/*.json', { eager: true, import: 'default' }) : undefined;

function read<Key extends string>(language: Language, page: string, keys: Key[]) {
	const path = `./text/${language}/${page}.json`;
	const file = files ? files[path] : JSON.parse(
		process.getBuiltinModule('fs').readFileSync(new URL(path, import.meta.url), 'utf8')
	);
	for (const key of keys) {
		if (typeof file?.[key] !== 'string' || !file[key].trim()) {
			throw new Error(`Missing text in ${page} (${language}): ${key}. Check src/lib/${path.slice(2)}`);
		}
	}
	return file as Record<Key, string>;
}

export const words = byLanguage((language) => read(language, 'site', [
	'locale', 'name', 'skip', 'menu', 'missing', 'explanation', 'home', 'error', 'retry', 'hours', 'closed', 'other', 'book', 'call'
]));

export function page<Key extends string>(name: string, ...keys: Key[]) {
	return byLanguage((language) => {
		const address = name === 'front' ? [] : ['slug'] as const;
		const text = read(language, name, ['menu', 'title', 'description', ...address, ...keys]);
		const root = language === languages[0] ? '/' : `/${language}/`;
		if (name === 'front') return { ...text, path: root };
		const { slug } = text;
		if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Check the address of ${name} (${language}): ${slug}`);
		return { ...text, path: `${root}${slug}/` };
	});
}
