import news from './news.json' with { type: 'json' };

export type Language = 'da' | 'en';
// The languages the site is published in. Without 'en', the English pages and the links to them are gone.
export const languages: readonly Language[] = ['da', 'en'];

// While this is true, search engines are asked to stay away and placeholders are allowed.
// Set it to false when the site is finished: the browser tests then fail on every placeholder left.
export const draft: boolean = false;
// Set it to false for a finished site that search engines should leave out, such as an example.
export const searchable: boolean = false;

export const siteUrl = 'https://eksempelby-cykler.devantler.tech';
export const siteName = 'Eksempelby Cykler';
// Shown when somebody shares a link: 1200 by 630 pixels, in `static/`. A PNG or JPEG, because not every service shows other kinds.
export const shareImage = '/share.jpg';
// The shop is made up. It has no address and no CVR number, because an invented one could belong to somebody.
export const company = { email: 'ned@devantler.tech' };

export interface PageText {
	path: string;
	menu: string;
	title: string;
	description: string;
}

export type PageId = 'front' | 'prices' | 'news' | 'contact' | 'privacy';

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
export const pageIds: PageId[] = ['front', 'prices', ...(posts.length > 0 ? (['news'] as const) : []), 'contact', 'privacy'];

export const pages: Record<PageId, Record<Language, PageText>> = {
	front: {
		da: {
			path: '/',
			menu: 'Forside',
			title: "Cykelværksted i Eksempelby | Eksempelby Cykler",
			description: "Få din cykel repareret i Eksempelby. Se priser på eftersyn, lapning og bremser, og find åbningstiderne. Et eksempel fra Devantler Tech."
		},
		en: {
			path: '/en/',
			menu: 'Home',
			title: "Bike repairs in Eksempelby | Eksempelby Cykler",
			description: "Get your bike repaired in Eksempelby. See prices for services, punctures and brakes, and find the opening hours. An example from Devantler Tech."
		}
	},
	prices: {
		da: {
			path: '/priser/',
			menu: 'Priser',
			title: "Priser på cykelreparation | Eksempelby Cykler",
			description: "Faste priser på eftersyn, lapning, bremser og gear. Reservedele kommer oveni, og du får prisen, før vi går i gang."
		},
		en: {
			path: '/en/prices/',
			menu: 'Prices',
			title: "Bike repair prices | Eksempelby Cykler",
			description: "Fixed prices for services, punctures, brakes and gears. Parts are extra, and you get the price before we start."
		}
	},
	news: {
		da: {
			path: '/nyheder/',
			menu: 'Nyheder',
			title: "Nyheder fra værkstedet | Eksempelby Cykler",
			description: "Råd om din cykel og besked om ferie og ændrede åbningstider. Et eksempel fra Devantler Tech."
		},
		en: {
			path: '/en/news/',
			menu: 'News',
			title: "News from the workshop | Eksempelby Cykler",
			description: "Tips for your bike, and word about holidays and changed opening hours. An example from Devantler Tech."
		}
	},
	contact: {
		da: {
			path: '/kontakt/',
			menu: 'Kontakt',
			title: "Åbningstider og kontakt | Eksempelby Cykler",
			description: "Værkstedet har åbent mandag til lørdag. Butikken er et eksempel, så beskeder herfra går til Devantler Tech."
		},
		en: {
			path: '/en/contact/',
			menu: 'Contact',
			title: "Opening hours and contact | Eksempelby Cykler",
			description: "The workshop is open Monday to Saturday. The shop is an example, so messages from here go to Devantler Tech."
		}
	},
	privacy: {
		da: {
			path: '/privatliv/',
			menu: 'Privatliv',
			title: "Privatliv | Eksempelby Cykler",
			description: "Siden sætter ingen cookies og henter intet fra andre firmaer. Devantler Tech er ansvarlig for det, du sender."
		},
		en: {
			path: '/en/privacy/',
			menu: 'Privacy',
			title: "Privacy | Eksempelby Cykler",
			description: "The site sets no cookies and loads nothing from other companies. Devantler Tech is responsible for what you send."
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
