import { createHmac, timingSafeEqual } from 'node:crypto';
import { STRIPE_KEY, STRIPE_WEBHOOK_SECRET } from '$app/env/private';
import { draft, languages, type Language } from '#lib/site.js';
import { deliverTo, price, products, shop, type Product } from '#lib/shop.js';
import { sendMail } from './contact.js';

// Buyers return here from Stripe. The web server refuses forms sent from any other address than ORIGIN,
// so a site with several addresses sets SHOP_ADDRESS and leaves ORIGIN out.
const origin = process.env.SHOP_ADDRESS ?? process.env.ORIGIN ?? '';
// The stand-ins have fixed loopback addresses. Never send a real key to them or use their signing secret online.
const local = STRIPE_KEY === 'rk_test_local' && STRIPE_WEBHOOK_SECRET === 'whsec_local' && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin);
const configured = local || (!draft &&
	/^rk_(test|live)_.+/.test(STRIPE_KEY) && STRIPE_KEY !== 'rk_test_local' &&
	/^whsec_.+/.test(STRIPE_WEBHOOK_SECRET) && STRIPE_WEBHOOK_SECRET !== 'whsec_local' &&
	origin.startsWith('https://') && URL.parse(origin)?.origin === origin
);
const api = local ? 'http://127.0.0.1:4242' : 'https://api.stripe.com';
export const checkout = local ? api : 'https://checkout.stripe.com';

async function stripe(id: string, fields?: Record<string, string>) {
	if (!configured) return;
	try {
		const response = await fetch(api + '/v1/checkout/sessions' + (id ? '/' + id : ''), {
			method: fields ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
			headers: { Authorization: `Bearer ${STRIPE_KEY}`, 'Stripe-Version': '2026-12-16.endive' },
			body: fields && new URLSearchParams(fields)
		});
		if (response.ok) return await response.json();
	} catch {
		// Neither the error nor the response is safe to log.
		return;
	}
}

/** The browser selects one product. Only the catalogue supplies the price, currency and description. */
export async function paymentPage(product: Product, language: Language) {
	const back = origin + shop[language].path;
	const { name, description } = product.texts[language];
	const session = await stripe('', {
		mode: 'payment', locale: language,
		success_url: back + '?return', cancel_url: back + '?cancel',
		'metadata[site]': origin, 'metadata[product]': product.id,
		'adaptive_pricing[enabled]': 'false',
		'line_items[0][quantity]': '1',
		'line_items[0][price_data][currency]': 'dkk',
		'line_items[0][price_data][unit_amount]': String(product.ore),
		'line_items[0][price_data][tax_behavior]': 'inclusive',
		'line_items[0][price_data][product_data][name]': name,
		'line_items[0][price_data][product_data][description]': description,
		...Object.fromEntries(deliverTo.map((country, index) => [`shipping_address_collection[allowed_countries][${index}]`, country]))
	});
	const url = URL.parse(session?.url);
	if (url?.origin === checkout && url.protocol === (local ? 'http:' : 'https:')) return url.href;
}

function signed(body: Buffer, header: string) {
	const parts = header.split(',').map((part) => part.trim());
	const time = parts.find((part) => part.startsWith('t='))?.slice(2);
	if (!time || !/^\d+$/.test(time) || Math.abs(Math.floor(Date.now() / 1000) - Number(time)) > 300) return false;
	const expected = createHmac('sha256', STRIPE_WEBHOOK_SECRET).update(time + '.').update(body).digest();
	return parts.some((part) => /^v1=[a-f0-9]{64}$/i.test(part) &&
		timingSafeEqual(expected, Buffer.from(part.slice(3), 'hex')));
}

// The event is a snapshot. Only the current Session knows whether a previous delivery sent mail.
async function notify(id: string, product: Product) {
	const session = await stripe(id);
	if (session?.id !== id || session.metadata?.site !== origin || session.metadata.product !== product.id ||
		session.payment_status !== 'paid' || session.currency !== 'dkk' || session.amount_total !== product.ore) return false;
	if (session.metadata.owner_notified === 'yes') return true;
	const subject = languages.map((language) => shop[language].paid).join(' / ');
	const names = languages.map((language) => product.texts[language].name).join(' / ');
	const body = `${id}\n${names}\n${price(product.ore, languages[0])}\n`;
	if (!(await sendMail(subject, body))) return false;
	const updated = await stripe(id, { 'metadata[owner_notified]': 'yes' });
	return updated?.id === id && updated.metadata?.owner_notified === 'yes';
}

// Concurrent deliveries to this process share the work. Nothing remains here when it finishes.
const sending = new Map<string, Promise<boolean>>();

export async function receivePayment(body: Buffer, signature: string) {
	if (!configured) return 503;
	if (!signed(body, signature)) return 400;
	let event;
	try {
		event = JSON.parse(body.toString('utf8'));
	} catch {
		return 400;
	}
	if (!event?.type) return 400;
	if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return 204;
	const session = event.data?.object;
	if (session?.object !== 'checkout.session' || event.livemode !== STRIPE_KEY.startsWith('rk_live_')) return 400;
	if (session.mode !== 'payment' || session.payment_status !== 'paid' || session.metadata?.site !== origin) return 204;
	const product = products.find(({ id }) => id === session.metadata.product);
	if (!product || session.currency !== 'dkk' || session.amount_total !== product.ore ||
		typeof session.id !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(session.id)) return 400;
	const id = session.id;
	const result = sending.get(id) ?? notify(id, product).finally(() => sending.delete(id));
	sending.set(id, result);
	return (await result) ? 204 : 503;
}
