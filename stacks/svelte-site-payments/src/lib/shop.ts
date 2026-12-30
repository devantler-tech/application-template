import type { Language } from './site.js';

export const shop = {
	da: {
		path: '/butik/', menu: 'Butik', title: 'Butik og handelsvilkår',
		description: 'Se vores varer, priser med moms og vilkår for levering og betaling.'
	},
	en: {
		path: '/en/shop/', menu: 'Shop', title: 'Shop and terms of sale',
		description: 'See our products, prices including VAT and terms for delivery and payment.'
	}
};

export interface Product {
	id: string;
	ore: number;
	texts: Record<Language, { name: string; description: string }>;
}

// One item per order. The price includes VAT and delivery. Keep the id and price while payments are pending.
export const products: Product[] = [
	{
		id: 'bread', ore: 4500,
		texts: {
			da: { name: 'Pladsholder – Rugbrød', description: 'Et rugbrød på 800 g med solsikkekerner.' },
			en: { name: 'Placeholder – Rye bread', description: 'One 800 g loaf with sunflower seeds.' }
		}
	},
	{
		id: 'buns', ore: 6000,
		texts: {
			da: { name: 'Pladsholder – Boller', description: 'Seks hvedeboller med birkes.' },
			en: { name: 'Placeholder – Rolls', description: 'Six wheat rolls with poppy seeds.' }
		}
	}
];

// Stripe asks for an address in one of these countries. Leave the list empty when the buyer picks the item up.
export const deliverTo: string[] = ['DK'];

export const phone = 'Pladsholder';
export const terms = {
	da: {
		delivery: 'Pladsholder – Hvordan, hvor og hvornår får kunden varen?',
		withdrawal: 'Pladsholder – Angiv frist, fremgangsmåde, formular og udgifter til retur.',
		exceptions: 'Pladsholder – Hvilke varer kan kunden ikke fortryde og hvorfor?',
		complaints: 'Pladsholder – Beskriv reklamationsret, kontakt og klageinstans.',
		privacy: 'Pladsholder – Hvem får oplysningerne, hvorfor og hvor længe?'
	},
	en: {
		delivery: 'Placeholder – How, where and when will the buyer get the item?',
		withdrawal: 'Placeholder – Give the deadline, steps, form and cost of returns.',
		exceptions: 'Placeholder – Which items are exempt and why?',
		complaints: 'Placeholder – Explain rights for faulty goods, whom to contact and where to appeal.',
		privacy: 'Placeholder – Who gets the details, why and for how long?'
	}
};

export const price = (ore: number, language: Language) =>
	(ore / 100).toLocaleString(language === 'da' ? 'da-DK' : 'en-GB', { style: 'currency', currency: 'DKK' });
