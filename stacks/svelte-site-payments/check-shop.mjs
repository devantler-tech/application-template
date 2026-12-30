// Runs before every build, including the image. No secrets are needed to build a shop.
import { readFileSync, readdirSync } from 'node:fs';
import { company, draft, languages, shareImage, siteName, sitePages, siteUrl } from './src/lib/site.ts';
import { deliverTo, phone, products } from './src/lib/shop.ts';
import { words } from './src/lib/text.ts';

function check(file, ...texts) {
	if (texts.some((text) => !text?.trim() || /pladsholder|placeholder|example\.(com|net|org|invalid)/i.test(text))) {
		throw new Error(`Replace the missing text or placeholder in ${file}`);
	}
}

const shop = 'src/lib/shop.ts';
check(shop, phone);
if (!products.length || new Set(products.map(({ id }) => id)).size !== products.length) {
	throw new Error(`List products with different ids in ${shop}`);
}
if (deliverTo.some((country) => !/^[A-Z]{2}$/.test(country))) throw new Error(`Write countries with two capital letters in ${shop}`);
for (const { id, ore } of products) {
	check(shop, id);
	if (!/^[a-z0-9-]+$/.test(id) || !Number.isSafeInteger(ore) || ore <= 0 || ore > 99999999) {
		throw new Error(`Check the id and price in øre in ${shop}`);
	}
}
for (const language of languages) {
	check(`src/lib/text/${language}`, JSON.stringify(words[language]));
	for (const { id, post, texts } of sitePages) {
		if (post) check(`src/lib/news.json (${language})`, JSON.stringify(post.texts[language]));
		else check(`src/lib/text/${language}/${id}.json`, JSON.stringify(texts[language]));
	}
}
if (draft) throw new Error('Finish the site and set draft to false in src/lib/site.ts');
check('src/lib/site.ts', siteName, company.address, company.registration, company.email, siteUrl, shareImage);
for (const file of readdirSync('src/lib/pages')) {
	if (file.endsWith('.svelte')) check(file, readFileSync(`src/lib/pages/${file}`, 'utf8'));
}
