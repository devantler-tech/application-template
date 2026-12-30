import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deliverTo, phone, price, products, terms } from '../src/lib/shop';
import { company, languages, pages, siteName } from '../src/lib/site';
import { startMailServer } from './mail-server';
import { checkout, startStripeServer } from './stripe-server';

let stripe: Awaited<ReturnType<typeof startStripeServer>>;
let mail: Awaited<ReturnType<typeof startMailServer>>;
test.beforeAll(async () => {
	stripe = await startStripeServer();
	mail = await startMailServer(2525);
});
test.afterAll(() => Promise.all([stripe.stop(), mail.stop()]));
test.beforeEach(({ baseURL }) => {
	expect(baseURL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
	stripe.sessions.length = mail.mails.length = 0;
	stripe.reads = stripe.updates = 0;
	mail.refuse = false;
});
test.use({ javaScriptEnabled: false });

const words: Record<string, { order: string; cancelled: string; returned: string; vat: string }> = {
	da: { order: 'Bestil og betal', cancelled: 'afbrudt', returned: 'kvittering', vat: 'inkl. moms' },
	en: { order: 'Order and pay', cancelled: 'cancelled', returned: 'receipt', vat: 'incl. VAT' }
};
for (const language of languages) {
	const text = pages.shop[language];
	const { order, cancelled, returned, vat } = words[language] ?? { ...text, cancelled: text.cancel };
	const { path } = text;

	test(`a buyer can use the keyboard and neither return proves payment (${language})`, async ({ page, baseURL }) => {
		await page.route('**/*', (route) =>
			new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()
		);
		const response = await page.goto(path);
		expect(response?.headers()['cache-control']).toBe('no-store');
		for (const detail of [siteName, company.address, company.registration, company.email, phone, ...Object.values(terms[language])]) {
			await expect(page.locator('main')).toContainText(detail);
		}
		const button = page.getByRole('button', { name: order }).first();
		await expect(button).toContainText(price(products[0].ore, language));
		await expect(button).toContainText(vat);
		// Editing the form in the browser must not change the price sent to Checkout.
		await button.evaluate((element) => element.insertAdjacentHTML('beforebegin', '<input type="hidden" name="price" value="1">'));
		for (let tab = 0; tab < 20 && !(await button.evaluate((element) => element.matches(':focus'))); tab++) {
			await page.keyboard.press('Tab');
		}
		await expect(button).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(checkout);
		expect(stripe.sessions).toHaveLength(1);
		const { fields } = stripe.sessions[0];
		expect([...fields.keys()].some((key) => key.startsWith('payment_method_types'))).toBe(false);
		// Without the address the owner could not send the item.
		expect([...fields].filter(([key]) => key.startsWith('shipping_address_collection')).map(([, country]) => country)).toEqual(deliverTo);
		expect(Object.fromEntries(fields)).toMatchObject({
			mode: 'payment', locale: language,
			'metadata[site]': baseURL,
			'metadata[product]': products[0].id,
			'adaptive_pricing[enabled]': 'false',
			'line_items[0][quantity]': '1',
			'line_items[0][price_data][currency]': 'dkk',
			'line_items[0][price_data][tax_behavior]': 'inclusive',
			'line_items[0][price_data][unit_amount]': String(products[0].ore),
			'line_items[0][price_data][product_data][name]': products[0].texts[language].name,
			'line_items[0][price_data][product_data][description]': products[0].texts[language].description,
			cancel_url: `${baseURL}${path}?cancel`,
			success_url: `${baseURL}${path}?return`
		});
		await page.goto(`${path}?cancel`);
		await expect(page.getByRole('status')).toContainText(cancelled);
		await page.goto(`${path}?return`);
		await expect(page.getByRole('status')).toContainText(returned);
		expect(mail.mails).toHaveLength(0);
		expect(stripe.reads).toBe(0);
		expect(stripe.updates).toBe(0);
	});
}

const shop = pages.shop[languages[0]].path;
test('an unknown product never reaches Stripe', async ({ request, baseURL }) => {
	const answer = await request.post(shop, {
		headers: { accept: 'text/html', origin: baseURL ?? '' }, form: { product: 'unknown-product' }, maxRedirects: 0
	});
	expect(answer.status()).toBe(400);
	expect(stripe.sessions).toHaveLength(0);
});

test('the site sets the price and Stripe can try again if mail fails', async ({ request, baseURL }) => {
	const product = products[products.length - 1];
	const answer = await request.post(shop, {
		headers: { accept: 'text/html', origin: baseURL ?? '' }, maxRedirects: 0,
		form: { product: product.id, price: '1', amount: '1', currency: 'usd', quantity: '5' }
	});
	expect(answer.status()).toBe(303);
	expect(answer.headers()['cache-control']).toBe('no-store');
	const { id, fields } = stripe.sessions[0];
	expect(fields.getAll('line_items[0][price_data][unit_amount]')).toEqual([String(product.ore)]);
	expect(fields.getAll('line_items[0][price_data][currency]')).toEqual(['dkk']);
	expect(fields.getAll('line_items[0][quantity]')).toEqual(['1']);

	const session = {
		id, object: 'checkout.session', mode: 'payment', payment_status: 'paid',
		amount_total: product.ore, currency: 'dkk', metadata: { site: fields.get('metadata[site]'), product: fields.get('metadata[product]') },
		customer_details: { email: 'buyer@example.invalid' }
	};
	const data = JSON.stringify({ livemode: false, id: `evt_${id}`, type: 'checkout.session.completed', data: { object: session } });
	const time = Math.floor(Date.now() / 1000);
	const signature = createHmac('sha256', 'whsec_local').update(`${time}.${data}`).digest('hex');
	const deliver = () => request.post('/stripe/', {
		data, headers: { 'content-type': 'application/json', 'stripe-signature': `t=${time},v1=${signature}` }
	});
	mail.refuse = true;
	expect((await deliver()).status()).toBe(503);
	expect(mail.mails).toHaveLength(0);
	expect(stripe.updates).toBe(0);
	expect(stripe.sessions[0].notified).toBeFalsy();
	mail.refuse = false;
	expect((await deliver()).ok()).toBe(true);
	expect(stripe.sessions[0].notified).toBe(true);
	expect(stripe.reads).toBe(2);
	expect((await deliver()).ok()).toBe(true);
	expect(stripe.reads).toBe(3);
	expect(stripe.updates).toBe(1);
	expect(mail.mails).toHaveLength(1);
	expect(mail.mails[0].Destination.ToAddresses).toEqual(['mailbox@example.invalid']);
	expect(mail.mails[0].content).toContain(id);
});
