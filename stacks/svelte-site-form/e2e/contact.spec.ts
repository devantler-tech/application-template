import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { languages, pages } from '../src/lib/site';
import { startMailServer } from './mail-server';
import { startSmtpServer } from './smtp-server';

// Match the delivery method that serve:test configures for the built site.
const startRelay = process.env.CONTACT_TEST_SMTP ? startSmtpServer : startMailServer;
let mail: Awaited<ReturnType<typeof startRelay>>;
test.beforeAll(async () => (mail = await startRelay(2525)));
test.afterAll(() => mail.stop());
test.beforeEach(() => {
	mail.mails.length = 0;
	mail.refuse = false;
});
// The form is a plain form, so it has to work for everybody without scripts.
test.use({ javaScriptEnabled: false });

const contact = pages.contact[languages[0]].path;

const words: Record<string, { name: string; email: string; text: string; send: string; failed: string }> = {
	da: { name: 'Navn', email: 'Mailadresse', text: 'Besked', send: 'Send besked', failed: 'blev ikke sendt' },
	en: { name: 'Name', email: 'Email address', text: 'Message', send: 'Send message', failed: 'was not sent' }
};
for (const language of languages) {
	const form = pages.contact[language];
	const { name, email, text, send, failed } = words[language] ?? form;

	test(`a visitor can correct a message and send it once (${language})`, async ({ page }) => {
		await page.goto(form.path);
		await page.getByLabel(name).fill('Åse');
		await page.getByLabel(email).fill('aase');
		await page.getByLabel(text).fill('Hvad koster det?');
		await page.getByRole('button', { name: send }).click();
		await expect(page.getByRole('alert')).toContainText(language === 'da' ? 'ikke sendt endnu' : form.check);
		await expect(page.getByLabel(email)).toHaveAccessibleDescription(language === 'da' ? 'Skriv en mailadresse, vi kan svare på.' : form.wrongEmail);
		await expect(page.getByLabel(text)).toHaveValue('Hvad koster det?');
		expect(mail.mails).toHaveLength(0);

		await page.getByLabel(email).fill('aase@example.invalid');
		await page.getByRole('button', { name: send }).click();
		await expect(page.getByRole('status')).toHaveText(language === 'da' ? 'Tak for din besked. Den er sendt.' : form.sent);
		await page.reload();
		await expect(page.getByRole('status')).toBeVisible();
		expect(mail.mails).toHaveLength(1);
		expect(mail.mails[0].content).toContain('Hvad koster det?');
	});

	test(`a message that could not be sent stays in the form (${language})`, async ({ page }) => {
		mail.refuse = true;
		await page.goto(pages.contact[language].path);
		await page.getByLabel(name).fill('Åse');
		await page.getByLabel(email).fill('aase@example.invalid');
		await page.getByLabel(text).fill('What does it cost?');
		await page.getByRole('button', { name: send }).click();
		await expect(page.getByRole('alert')).toContainText(failed);
		await expect(page.getByRole('alert').getByRole('link')).toHaveAttribute('href', /^mailto:/);
		await expect(page.getByLabel(text)).toHaveValue('What does it cost?');
	});
}

test.describe('with scripts', () => {
	// The accessibility check is a script itself.
	test.use({ javaScriptEnabled: true });

	for (const language of languages) {
		test(`the marked fields work for everyone (${language})`, async ({ page }) => {
			await page.goto(pages.contact[language].path);
			await page.getByRole('button', { name: words[language]?.send ?? pages.contact[language].send }).click();
			await expect(page.getByRole('alert')).toBeVisible();
			expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
		});
	}
});

test('another website can not send the form', async ({ request }) => {
	const answer = await request.post(contact, {
		headers: { origin: 'https://example.com' },
		form: { name: 'Åse', email: 'aase@example.invalid', text: 'Hej' }
	});
	expect(answer.status()).toBe(403);
	expect(mail.mails).toHaveLength(0);
});

test('a program that fills in every field sends nothing', async ({ request, baseURL }) => {
	const answer = await request.post(contact, {
		headers: { origin: baseURL ?? '' },
		form: { name: 'Åse', email: 'aase@example.invalid', text: 'Hej', website: 'https://example.com' }
	});
	expect(answer.ok()).toBe(true);
	expect(mail.mails).toHaveLength(0);
});

test('the contact page is protected and never kept by a browser', async ({ request }) => {
	const headers = (await request.get(contact)).headers();
	expect(headers['content-security-policy']).toContain("form-action 'self'");
	expect(headers).toMatchObject({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
});
