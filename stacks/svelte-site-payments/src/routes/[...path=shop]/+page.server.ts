import { error, fail, redirect } from '@sveltejs/kit';
import { checkout, paymentPage } from '#lib/server/payments.js';
import { products } from '#lib/shop.js';
import { findPage } from '#lib/site.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ url, setHeaders }) => {
	// Browsers check form-action again on the redirect to Stripe. Only this page needs that exception.
	setHeaders({
		'cache-control': 'no-store',
		'content-security-policy': `default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self' ${checkout}; frame-ancestors 'none'`
	});
	return findPage(url.pathname) ?? error(404, 'Not found');
};

export const actions = {
	default: async ({ request, url, setHeaders }) => {
		const { language } = findPage(url.pathname) ?? error(404, 'Not found');
		const data = await request.formData();
		const item = products.find(({ id }) => id === data.get('product'));
		if (!item) return fail(400, { unknown: true });
		const address = await paymentPage(item, language);
		if (!address) return fail(503, { failed: true });
		setHeaders({ 'cache-control': 'no-store' });
		redirect(303, address, { external: [checkout] });
	}
} satisfies Actions;
