import { contactLinks } from './contact-links.ts';
import { contact } from './contact.ts';
import { byLanguage, languages, page, type Language } from './text.ts';
import news from './news.json' with { type: 'json' };

export { languages, type Language };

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
	email: 'hej@example.invalid',
	phone: '',
	bookingUrl: ''
};
export const { bookingHref, phoneHref } = contactLinks(company);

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

export const pages = {
	front: page('front', 'heading', 'intro', 'action', 'steps', 'first', 'next', 'last'),
	news: page('news', 'back'),
	contact,
	privacy: page('privacy', 'responsible', 'questions', 'visiting', 'visit', 'writing', 'message', 'rights', 'complaint', 'authority', 'link')
} satisfies Record<PageId, Record<Language, PageText>>;

for (const language of languages) {
	if (URL.parse(pages.privacy[language].link)?.protocol !== 'https:') throw new Error(`Check the privacy link (${language})`);
}

const shorten = (text: string) => (text.length <= 160 ? text : text.slice(0, 159).replace(/\s+\S*$/, '') + '…');

function postPage(post: Post) {
	// Refreshing the news can replace old posts that lack the new language.
	// Only read the translations when a page is needed, and only once.
	let texts: Record<Language, PageText> | undefined;
	return {
		id: 'news' as const,
		post,
		get texts() {
			return texts ??= byLanguage((language) => {
				const text = post.texts?.[language];
				if (!text?.title?.trim() || !text.text?.trim() || (post.picture && !text.picture?.trim())) {
					throw new Error(`Missing text in news/${post.id} (${language})`);
				}
				return {
					path: `${pages.news[language].path}${post.id}/`,
					menu: pages.news[language].menu,
					title: text.title,
					description: shorten(text.text.replace(/\s+/g, ' '))
				};
			});
		}
	};
}

/** Every page with an address of its own: the pages above, and one for each post. */
export const sitePages: { id: PageId; post?: Post; texts: Record<Language, PageText> }[] = [
	...pageIds.map((id) => ({ id, texts: pages[id] })),
	...posts.map(postPage)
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
