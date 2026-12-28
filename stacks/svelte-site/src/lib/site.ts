export const languages = ['da', 'en'] as const;
export type Language = (typeof languages)[number];

// While this is true, search engines are asked to stay away and placeholders are allowed.
// Set it to false when the site is finished: the browser tests then fail on every placeholder left.
export const draft: boolean = true;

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

export const pageIds = ['front', 'contact', 'privacy'] as const;
export type PageId = (typeof pageIds)[number];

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

export function findPage(path: string): { id: PageId; language: Language } | undefined {
	for (const id of pageIds) {
		for (const language of languages) {
			if (pages[id][language].path === path) return { id, language };
		}
	}
	return undefined;
}

export const absolute = (path: string) => new URL(path, siteUrl).href;
