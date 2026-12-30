import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startMailServer } from '../../../e2e/mail-server.js';
import { startSmtpServer } from '../../../e2e/smtp-server.js';
import { checkMessage, hourlyLimit, longest } from './contact.js';

const settings = vi.hoisted(() => ({
	CONTACT_TO: 'mailbox@example.invalid',
	CONTACT_PROJECT: 'corner-bakery',
	SMTP_URL: '',
	SMTP_FROM: ''
}));
vi.mock('$app/env/private', () => settings);

const message = { name: 'Åse Ø', email: 'aase@example.invalid', text: 'Hej\nHvad koster det?' };
let mail: Awaited<ReturnType<typeof startMailServer>>;

beforeEach(async () => {
	mail = await startMailServer();
	vi.stubEnv('AWS_ENDPOINT_URL_SESV2', `http://127.0.0.1:${mail.port}`);
	vi.stubEnv('AWS_REGION', 'eu-central-1');
	vi.stubEnv('AWS_ACCESS_KEY_ID', 'test');
	vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test');
	// A fresh copy for every test, because the hourly count is kept in memory.
	vi.resetModules();
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	await mail.stop();
});

const send = async (changed = {}) => (await import('./contact.js')).sendMessage({ ...message, ...changed });

describe('a message', () => {
	it('is sent to the mailbox of the site, with the visitor as the reply address only', async () => {
		expect(await send()).toBe(true);
		expect(mail.mails).toHaveLength(1);
		// Amazon refuses a message that differs from the project's mail sender in any of these.
		expect(mail.mails[0]).toMatchObject({
			FromEmailAddress: expect.stringMatching(/<corner-bakery@send\.devantler\.tech>$/),
			Destination: { ToAddresses: [settings.CONTACT_TO] },
			TenantName: 'corner-bakery',
			ConfigurationSetName: 'mail-sender-corner-bakery',
			FeedbackForwardingEmailAddress: 'postmaster@devantler.tech'
		});
		expect(mail.mails[0].content).toMatch(/^From: .*<corner-bakery@send\.devantler\.tech>\r?$/m);
		expect(mail.mails[0].content).toMatch(/^Reply-To: .*<aase@example\.invalid>\r?$/m);
	});

	it('is not sent when Amazon refuses it, and nothing in it is logged', async () => {
		mail.refuse = true;
		expect(await send()).toBe(false);
		expect(mail.mails).toHaveLength(0);
		const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
		expect(logged).toContain('AccessDeniedException');
		for (const part of [message.name, message.email, 'koster', settings.CONTACT_TO]) expect(logged).not.toContain(part);
	});

	it('is not sent when Amazon is away', async () => {
		vi.stubEnv('AWS_ENDPOINT_URL_SESV2', 'http://127.0.0.1:1');
		expect(await send()).toBe(false);
	});

	it('is held back over the hourly limit, and let through an hour later', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: 0 });
		for (let sent = 0; sent < hourlyLimit; sent++) expect(await send()).toBe(true);
		expect(await send()).toBe(false);
		expect(mail.mails).toHaveLength(hourlyLimit);
		vi.setSystemTime(60 * 60 * 1000);
		expect(await send()).toBe(true);
	});
});

describe('with a local SMTP relay', () => {
	let relay: Awaited<ReturnType<typeof startSmtpServer>>;
	let smtpUrl: string;
	const sender = 'relay@example.invalid';

	beforeEach(async () => {
		relay = await startSmtpServer();
		smtpUrl = `smtp://127.0.0.1:${relay.port}`;
		vi.doMock('$app/env/private', () => ({ ...settings, SMTP_URL: smtpUrl, SMTP_FROM: sender }));
	});

	afterEach(async () => {
		vi.doMock('$app/env/private', () => settings);
		await relay.stop();
	});

	it('uses the configured sender and keeps the visitor as the reply address', async () => {
		expect(await send()).toBe(true);
		expect(mail.mails).toHaveLength(0);
		expect(relay.mails).toHaveLength(1);
		expect(relay.mails[0]).toMatchObject({ from: sender, to: [settings.CONTACT_TO] });
		expect(relay.mails[0].content).toMatch(/^From: .*<relay@example\.invalid>\r?$/m);
		expect(relay.mails[0].content).toMatch(/^Reply-To: .*<aase@example\.invalid>\r?$/m);
		expect(relay.mails[0].content).toContain('Hvad koster det?');
	});

	it('reports refusal without leaking relay diagnostics or trying SES', async () => {
		relay.refuse = true;
		expect(await send()).toBe(false);
		expect(relay.attempts).toBe(1);
		expect(relay.mails).toHaveLength(0);
		expect(mail.mails).toHaveLength(0);
		expect(console.error).toHaveBeenCalled();
		const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
		for (const part of [message.name, message.email, 'koster', settings.CONTACT_TO, sender, smtpUrl]) {
			expect(logged).not.toContain(part);
		}
	});

	it('requires TLS before signing in to an SMTP relay', async () => {
		const endpoint = new URL(smtpUrl);
		endpoint.username = 'loopback-fixture';
		vi.doMock('$app/env/private', () => ({ ...settings, SMTP_URL: endpoint.href, SMTP_FROM: sender }));
		expect(await send()).toBe(false);
		expect(relay.attempts).toBe(0);
		expect(mail.mails).toHaveLength(0);
	});
});

describe('the fields', () => {
	it('are right in an ordinary message and at their longest', () => {
		expect(checkMessage(message)).toEqual([]);
		expect(checkMessage({ ...message, name: 'n'.repeat(longest.name), text: 't'.repeat(longest.text) })).toEqual([]);
	});

	it.each([
		['name', ''],
		['name', 'n'.repeat(longest.name + 1)],
		['name', 'Åse\r\nBcc: someone@example.invalid'],
		['email', ''],
		['email', 'aase'],
		['email', 'aase@example.invalid, someone@example.invalid'],
		['email', 'aase@example.invalid\r\nBcc: someone@example.invalid'],
		['email', `${'a'.repeat(longest.email)}@example.invalid`],
		['text', ''],
		['text', 't'.repeat(longest.text + 1)]
	])('are refused: %s %j', (field, value) => {
		expect(checkMessage({ ...message, [field]: value })).toEqual([field]);
	});
});
