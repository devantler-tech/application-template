import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startMailServer } from '../../../e2e/mail-server.js';
import { startStripeServer } from '../../../e2e/stripe-server.js';
import { products } from '../shop.js';

vi.mock('$app/env/private', () => ({
	CONTACT_TO: 'mailbox@example.invalid', CONTACT_PROJECT: 'corner-bakery',
	SMTP_URL: '', SMTP_FROM: '',
	STRIPE_KEY: 'rk_test_local', STRIPE_WEBHOOK_SECRET: 'whsec_local'
}));

const site = 'http://127.0.0.1:4173';
const product = products[0];
const paid = {
	id: 'cs_test_sale', object: 'checkout.session', mode: 'payment', payment_status: 'paid',
	amount_total: product.ore, currency: 'dkk', metadata: { product: product.id, site },
	customer_details: { name: 'Søren', email: 'buyer@example.invalid' }
};
const completed = 'checkout.session.completed';
const later = 'checkout.session.async_payment_succeeded';
const event = (changes = {}, type = completed) => Buffer.from(JSON.stringify({
	id: 'evt_test', type, livemode: false, data: { object: { ...paid, ...changes } }
}, null, 2));
const sign = (body: Buffer, age = 0) => {
	const time = Math.floor(Date.now() / 1000) - age;
	const mac = createHmac('sha256', 'whsec_local').update(`${time}.`).update(body).digest('hex');
	return `t=${time},v1=${mac}`;
};

let stripe: Awaited<ReturnType<typeof startStripeServer>>;
let mail: Awaited<ReturnType<typeof startMailServer>>;
let receive: typeof import('./payments.js').receivePayment;
async function newCopy() {
	vi.resetModules();
	return (await import('./payments.js')).receivePayment;
}

beforeEach(async () => {
	stripe = await startStripeServer();
	stripe.sessions.push({ id: paid.id, fields: new URLSearchParams({
		'metadata[site]': site, 'metadata[product]': product.id,
		'line_items[0][price_data][unit_amount]': String(product.ore),
		'line_items[0][price_data][currency]': 'dkk', mode: 'payment'
	}) });
	mail = await startMailServer();
	vi.stubEnv('SHOP_ADDRESS', site);
	vi.stubEnv('ORIGIN', undefined);
	vi.stubEnv('AWS_ENDPOINT_URL_SESV2', `http://127.0.0.1:${mail.port}`);
	vi.stubEnv('AWS_REGION', 'eu-central-1');
	vi.stubEnv('AWS_ACCESS_KEY_ID', 'test');
	vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test');
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	receive = await newCopy();
});

afterEach(async () => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	await Promise.all([stripe.stop(), mail.stop()]);
});

it('checks the exact bytes, all v1 signatures and a five minute window before doing any work', async () => {
	const body = event();
	for (const header of ['', 't=0,v1=bad', sign(event({ amount_total: 1 })), sign(body, 301), sign(body, -301)]) {
		expect(await receive(body, header)).toBe(400);
	}
	expect(await receive(Buffer.from(JSON.stringify(JSON.parse(body.toString()))), sign(body))).toBe(400);
	expect(stripe.reads).toBe(0);
	expect(mail.mails).toHaveLength(0);
	expect(await receive(body, `v1=${'0'.repeat(64)},${sign(body)}`)).toBe(204);
	expect(mail.mails).toHaveLength(1);
});

it('ignores cancellation, another site and an unpaid completion until Stripe reports payment', async () => {
	for (const body of [event({}, 'checkout.session.expired'), event({ metadata: {} }), event({ payment_status: 'unpaid' })]) {
		expect(await receive(body, sign(body))).toBe(204);
	}
	expect(stripe.reads).toBe(0);
	expect(mail.mails).toHaveLength(0);
	const body = event({}, later);
	expect(await receive(body, sign(body))).toBe(204);
	expect(mail.mails).toHaveLength(1);
});

it('refuses an unknown product, a different currency or the wrong total', async () => {
	for (const body of [event({ metadata: { site, product: '?' } }), event({ currency: 'usd' }), event({ amount_total: 1 })]) {
		expect(await receive(body, sign(body))).toBe(400);
	}
	expect(stripe.reads).toBe(0);
	expect(mail.mails).toHaveLength(0);
});

it('shares a send in progress and reads the mark after a restart or on another copy', async () => {
	const second = await newCopy();
	const body = event();
	const signature = sign(body);
	expect(await Promise.all([receive(body, signature), receive(body, signature)])).toEqual([204, 204]);
	expect(await second(body, signature)).toBe(204);
	const restarted = await newCopy();
	const other = event({}, later);
	expect(await restarted(other, sign(other))).toBe(204);
	expect(stripe.reads).toBe(3);
	expect(stripe.updates).toBe(1);
	expect(mail.mails).toHaveLength(1);
	expect(mail.mails[0].content).not.toContain('buyer@example.invalid');
});

it('asks for a retry on failure and marks only after acceptance, without logging the order', async () => {
	const body = event();
	const deliver = () => receive(body, sign(body));
	stripe.refuseRead = true;
	expect(await deliver()).toBe(503);
	expect(mail.mails).toHaveLength(0);
	stripe.refuseRead = false;
	mail.refuse = true;
	expect(await deliver()).toBe(503);
	expect(stripe.updates).toBe(0);
	mail.refuse = false;
	stripe.refuseUpdate = true;
	expect(await deliver()).toBe(503);
	expect(mail.mails).toHaveLength(1);
	stripe.refuseUpdate = false;
	expect(await deliver()).toBe(204);
	expect(await deliver()).toBe(204);
	// The first mail went out before the write failed. The retry has the same reference.
	expect(mail.mails).toHaveLength(2);
	for (const message of mail.mails) expect(message.content).toContain(paid.id);
	expect(console.error).not.toHaveBeenCalled();
});
