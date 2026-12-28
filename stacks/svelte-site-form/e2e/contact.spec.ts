import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { SMTPServer } from 'smtp-server';
import { pages } from '../src/lib/site';

// The mail server the site is told to use in playwright.config.ts. It takes every message, or none.
let mails: string[] = [];
let refuse = false;
const mailServer = new SMTPServer({
	authOptional: true,
	disabledCommands: ['STARTTLS'],
	onData(stream, _session, done) {
		let content = '';
		stream.on('data', (chunk: Buffer) => (content += chunk.toString()));
		stream.on('end', () => {
			if (refuse) return done(new Error('refused'));
			mails.push(content);
			done();
		});
	}
});

test.beforeAll(() => new Promise<void>((resolve) => mailServer.listen(2525, '127.0.0.1', resolve)));
test.afterAll(() => new Promise<void>((resolve) => mailServer.close(resolve)));
test.beforeEach(() => {
	mails = [];
	refuse = false;
});
// The form is a plain form, so it has to work for everybody without scripts.
test.use({ javaScriptEnabled: false });

const contact = pages.contact.da.path;

test('a visitor can correct a message and send it once', async ({ page }) => {
	await page.goto(contact);
	await page.getByLabel('Navn').fill('Åse');
	await page.getByLabel('Mailadresse').fill('aase');
	await page.getByLabel('Besked').fill('Hvad koster det?');
	await page.getByRole('button', { name: 'Send besked' }).click();
	await expect(page.getByRole('alert')).toContainText('ikke sendt endnu');
	await expect(page.getByLabel('Mailadresse')).toHaveAccessibleDescription('Skriv en mailadresse, vi kan svare på.');
	await expect(page.getByLabel('Besked')).toHaveValue('Hvad koster det?');
	expect(mails).toHaveLength(0);

	await page.getByLabel('Mailadresse').fill('aase@example.invalid');
	await page.getByRole('button', { name: 'Send besked' }).click();
	await expect(page.getByRole('status')).toHaveText('Tak for din besked. Den er sendt.');
	await page.reload();
	await expect(page.getByRole('status')).toBeVisible();
	expect(mails).toHaveLength(1);
	expect(mails[0]).toContain('Hvad koster det?');
});

test('a message that could not be sent stays in the form', async ({ page }) => {
	refuse = true;
	await page.goto(pages.contact.en.path);
	await page.getByLabel('Name').fill('Åse');
	await page.getByLabel('Email address').fill('aase@example.invalid');
	await page.getByLabel('Message').fill('What does it cost?');
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page.getByRole('alert')).toContainText('was not sent');
	await expect(page.getByRole('alert').getByRole('link')).toHaveAttribute('href', /^mailto:/);
	await expect(page.getByLabel('Message')).toHaveValue('What does it cost?');
});

test.describe('with scripts', () => {
	// The accessibility check is a script itself.
	test.use({ javaScriptEnabled: true });

	test('the marked fields work for everyone', async ({ page }) => {
		await page.goto(contact);
		await page.getByRole('button', { name: 'Send besked' }).click();
		await expect(page.getByRole('alert')).toBeVisible();
		expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	});
});

test('another website can not send the form', async ({ request }) => {
	const answer = await request.post(contact, {
		headers: { origin: 'https://example.com' },
		form: { name: 'Åse', email: 'aase@example.invalid', text: 'Hej' }
	});
	expect(answer.status()).toBe(403);
	expect(mails).toHaveLength(0);
});

test('a program that fills in every field sends nothing', async ({ request, baseURL }) => {
	const answer = await request.post(contact, {
		headers: { origin: baseURL ?? '' },
		form: { name: 'Åse', email: 'aase@example.invalid', text: 'Hej', website: 'https://example.com' }
	});
	expect(answer.ok()).toBe(true);
	expect(mails).toHaveLength(0);
});
