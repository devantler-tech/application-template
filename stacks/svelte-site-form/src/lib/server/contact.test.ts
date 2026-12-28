import { SMTPServer } from 'smtp-server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkMessage, hourlyLimit, longest } from './contact.js';

const settings = vi.hoisted(() => ({
	CONTACT_TO: 'mailbox@example.invalid',
	CONTACT_FROM: 'website@example.invalid',
	SMTP_HOST: '127.0.0.1',
	SMTP_PORT: '',
	SMTP_USER: '',
	SMTP_PASSWORD: ''
}));
vi.mock('$app/env/private', () => settings);

const message = { name: 'Åse Ø', email: 'aase@example.invalid', text: 'Hej\nHvad koster det?' };
let mails: { from: string; to: string[]; content: string }[];
let refuse: boolean;
let server: SMTPServer;

beforeEach(async () => {
	mails = [];
	refuse = false;
	server = new SMTPServer({
		authOptional: true,
		disabledCommands: ['STARTTLS'],
		onData(stream, session, done) {
			let content = '';
			stream.on('data', (chunk: Buffer) => (content += chunk.toString()));
			stream.on('end', () => {
				if (refuse) return done(new Error('refused'));
				const { mailFrom, rcptTo } = session.envelope;
				mails.push({ from: mailFrom ? mailFrom.address : '', to: rcptTo.map(({ address }) => address), content });
				done();
			});
		}
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	settings.SMTP_PORT = String((server.server.address() as { port: number }).port);
	// A fresh copy for every test, because the hourly count is kept in memory.
	vi.resetModules();
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	await new Promise<void>((resolve) => server.close(resolve));
});

const send = async (changed = {}) => (await import('./contact.js')).sendMessage({ ...message, ...changed });

describe('a message', () => {
	it('is sent to the mailbox of the site, with the visitor as the reply address only', async () => {
		expect(await send()).toBe(true);
		expect(mails).toHaveLength(1);
		expect(mails[0]).toMatchObject({ from: settings.CONTACT_FROM, to: [settings.CONTACT_TO] });
		expect(mails[0].content).toMatch(/^From: .*<website@example\.invalid>\r?$/m);
		expect(mails[0].content).toMatch(/^Reply-To: .*<aase@example\.invalid>\r?$/m);
	});

	it('is not sent when the mail server refuses it, and nothing in it is logged', async () => {
		refuse = true;
		expect(await send()).toBe(false);
		expect(mails).toHaveLength(0);
		const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
		for (const part of [message.name, message.email, 'koster', settings.CONTACT_TO]) expect(logged).not.toContain(part);
	});

	it('is not sent when the mail server is away', async () => {
		settings.SMTP_PORT = '1';
		expect(await send()).toBe(false);
	});

	it('is not sent without encryption to a mail server on another machine', async () => {
		settings.SMTP_HOST = 'localhost';
		expect(await send()).toBe(false);
		settings.SMTP_HOST = '127.0.0.1';
		expect(mails).toHaveLength(0);
	});

	it('is held back over the hourly limit, and let through an hour later', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: 0 });
		for (let sent = 0; sent < hourlyLimit; sent++) expect(await send()).toBe(true);
		expect(await send()).toBe(false);
		expect(mails).toHaveLength(hourlyLimit);
		vi.setSystemTime(60 * 60 * 1000);
		expect(await send()).toBe(true);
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
