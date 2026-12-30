import { byLanguage, page, words, type Language } from './text.ts';

// One item per order. The price includes VAT and delivery. Keep the id and price while payments are pending.
const catalogue = [
	{ id: 'bread', ore: 4500 },
	{ id: 'buns', ore: 6000 }
];

// Stripe asks for an address in one of these countries. Leave the list empty when the buyer picks the item up.
export const deliverTo: string[] = ['DK'];
export const phone = 'Pladsholder';

export const sections = ['delivery', 'withdrawal', 'exceptions', 'complaints', 'privacy'] as const;
export const shop = page('shop',
	'pay', 'terms', 'order', 'vat', 'seller', 'cancel', 'returned', 'unknown', 'failed', 'paid',
	...sections, ...sections.map((key) => `${key}Text` as const),
	...catalogue.flatMap(({ id }) => [`${id}Name`, `${id}Description`] as const)
);

export const terms = byLanguage((language) =>
	Object.fromEntries(sections.map((key) => [key, shop[language][`${key}Text`]]))
);

export const products = catalogue.map(({ id, ore }) => ({
	id, ore,
	texts: byLanguage((language) => ({
		name: shop[language][`${id}Name`],
		description: shop[language][`${id}Description`]
	}))
}));
export type Product = (typeof products)[number];

export const price = (ore: number, language: Language) =>
	(ore / 100).toLocaleString(words[language].locale, { style: 'currency', currency: 'DKK' });
