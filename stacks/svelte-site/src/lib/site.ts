import news from './news.json' with { type: 'json' };

export type Language = 'da' | 'en';
// The languages the site is published in. Without 'en', the English pages and the links to them are gone.
export const languages: readonly Language[] = ['da', 'en'];

// While this is true, search engines are asked to stay away and placeholders are allowed.
// Set it to false when the site is finished: the browser tests then fail on every placeholder left.
export const draft: boolean = true;
// Set it to false for a finished site that search engines should leave out, such as an example.
export const searchable: boolean = true;

// visitor-statistics:begin
// Set these values only for a site that has the visitor statistics add-on.
export const visitorStatistics: {
	origin: string;
	websiteId: string;
	operator: string;
	retention: Record<Language, string>;
} | undefined = undefined;
// visitor-statistics:end

export const siteUrl = 'https://example.invalid';
export const siteName = 'Pladsholder';
// Shown when somebody shares a link: 1200 by 630 pixels, in `static/`. A PNG or JPEG, because not every service shows other kinds.
export const shareImage = '/pladsholder.png';
export const company = {
	address: 'Pladsholder 1, 1234 Pladsholder',
	registration: 'CVR 00000000 (pladsholder)',
	email: 'hej@example.invalid'
};

export interface PageText {
	path: string;
	menu: string;
	title: string;
	description: string;
}

export type PageId = 'front' | 'news' | 'contact' | 'privacy';

/** One entry in `news.json`. The texts are shown as they are, so a post can't add code to the site. */
export interface Post {
	id: string;
	date: string;
	/** When a fetched post was last changed. Our customer portal uses it to see which version the site shows. */
	saved?: string;
	picture?: string;
	texts: Record<Language, { title: string; text: string; picture?: string }>;
}

export const posts = (news as Post[]).toSorted((one, other) => other.date.localeCompare(one.date));
// The news page is there when there is something to read on it.
export const pageIds: PageId[] = ['front', ...(posts.length > 0 ? (['news'] as const) : []), 'contact', 'privacy'];

export const pages: Record<PageId, Record<Language, PageText>> = {
	front: {
		da: {
			path: '/',
			menu: 'Forside',
			title: 'Pladsholder: Hvad I laver, og hvor',
			description: 'Pladsholder: Skriv med en eller to sætninger, hvad kunden får hos jer. Teksten vises i søgeresultater.'
		},
		en: {
			path: '/en/',
			menu: 'Home',
			title: 'Placeholder: What you do, and where',
			description: 'Placeholder: Say in one or two sentences what a customer gets from you. Search engines show this text.'
		}
	},
	news: {
		da: {
			path: '/nyheder/',
			menu: 'Nyheder',
			title: 'Nyheder fra Pladsholder',
			description: 'Pladsholder: Skriv, hvad nyhederne handler om, og hvem de er til. Teksten vises i søgeresultater.'
		},
		en: {
			path: '/en/news/',
			menu: 'News',
			title: 'News from Placeholder',
			description: 'Placeholder: Say what the news is about and who it is for. Search engines show this text.'
		}
	},
	contact: {
		da: {
			path: '/kontakt/',
			menu: 'Kontakt',
			title: 'Kontakt Pladsholder',
			description: 'Pladsholder: Skriv, hvordan kunden får fat i jer, og hvor hurtigt I svarer på en henvendelse.'
		},
		en: {
			path: '/en/contact/',
			menu: 'Contact',
			title: 'Contact Placeholder',
			description: 'Placeholder: Say how a customer can reach you, and how soon you answer when somebody writes.'
		}
	},
	privacy: {
		da: {
			path: '/privatliv/',
			menu: 'Privatliv',
			title: 'Privatliv hos Pladsholder',
			description: 'Pladsholder: Skriv kort, hvilke oplysninger I gemmer, når nogen skriver til jer, og hvor længe.'
		},
		en: {
			path: '/en/privacy/',
			menu: 'Privacy',
			title: 'Privacy at Placeholder',
			description: 'Placeholder: Say briefly which details you keep when somebody writes to you, and for how long.'
		}
	}
};

const shorten = (text: string) => (text.length <= 160 ? text : text.slice(0, 159).replace(/\s+\S*$/, '') + '…');

/** Every page with an address of its own: the pages above, and one for each post. */
export const sitePages: { id: PageId; post?: Post; texts: Record<Language, PageText> }[] = [
	...pageIds.map((id) => ({ id, texts: pages[id] })),
	...posts.map((post) => {
		const text = (language: Language): PageText => ({
			path: `${pages.news[language].path}${post.id}/`,
			menu: pages.news[language].menu,
			title: post.texts[language].title,
			description: shorten(post.texts[language].text.replace(/\s+/g, ' '))
		});
		return { id: 'news' as const, post, texts: Object.fromEntries(languages.map((language) => [language, text(language)])) as Record<Language, PageText> };
	})
];

export function findPage(path: string) {
	for (const page of sitePages) {
		for (const language of languages) {
			if (page.texts[language].path === path) return { ...page, language };
		}
	}
	return undefined;
}

export const absolute = (path: string) => new URL(path, siteUrl).href;
