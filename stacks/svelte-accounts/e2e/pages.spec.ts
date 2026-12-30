import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { codeFor, owner, test } from './fixture.js';

for (const scripts of [false, true]) {
	test.describe(scripts ? 'with axe' : 'without scripts', () => {
		test.use({ javaScriptEnabled: scripts });

		for (const lang of ['da', 'en']) {
			test(`sign in, edit a profile and note, manage accounts and delete your own (${lang})`, async ({ page }) => {
				const da = lang === 'da';
				const button = (name: string) => page.getByRole('button', { name, exact: true });
				const link = (name: string) => page.getByRole('link', { name, exact: true });
				const address = page.getByLabel(da ? 'Mailadresse' : 'Email address');
				const email = `maja-${randomUUID()}@example.invalid`;

				async function check(title: string) {
					await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
					await expect(page.locator('html')).toHaveAttribute('lang', lang);
					await expect(page.locator('script, link[rel="modulepreload"]')).toHaveCount(0);
					expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
					// Only the accessibility check needs scripting.
					if (scripts) expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
				}

				const login = da ? 'Log ind' : 'Sign in';
				const send = da ? 'Send kode' : 'Send code';
				const account = da ? 'Min konto' : 'My account';
				const note = da ? 'Min note' : 'My note';
				const list = da ? 'Alle konti' : 'All accounts';
				const logout = da ? 'Log ud' : 'Sign out';

				async function signInAs(recipient: string) {
					await address.fill(recipient);
					await button(send).click();
					await check(da ? 'Se din mail' : 'Check your email');
					const code = page.getByLabel(da ? 'Kode på 8 cifre' : '8-digit code');
					const value = await codeFor(recipient);
					if (recipient === email) {
						await code.fill(value === '00000000' ? '11111111' : '00000000');
						await button(login).click();
						await expect(page.getByRole('alert')).toBeVisible();
						await expect(code).toHaveValue('');
						await check(da ? 'Se din mail' : 'Check your email');
					}
					await code.fill(value);
					await button(login).click();
					await check(account);
					await expect(page.getByText(recipient, { exact: true })).toBeVisible();
				}

				await page.goto('/');
				if (!da) await button('English').click();
				await check(login);
				await address.fill('maja');
				await button(send).click();
				await expect(page.getByRole('alert')).toBeVisible();
				await check(login);

				await signInAs(email);
				await expect(link(list)).toHaveCount(0);
				const name = page.getByLabel(da ? 'Navn' : 'Name');
				await name.fill(' ');
				await button(da ? 'Gem navn' : 'Save name').click();
				await expect(name).toHaveAttribute('aria-invalid', 'true');
				await check(account);
				await name.fill('Maja Eksempel');
				await button(da ? 'Gem navn' : 'Save name').click();
				await expect(page.getByRole('status')).toBeVisible();
				await link(note).click();
				await check(note);
				const field = page.getByLabel(da ? 'Privat note' : 'Private note');
				await field.fill('Æbler & pærer');
				await button(da ? 'Gem note' : 'Save note').click();
				await expect(page.getByRole('status')).toBeVisible();
				await link(account).click();
				await expect(name).toHaveValue('Maja Eksempel');
				await link(note).click();
				await expect(field).toHaveValue('Æbler & pærer');
				await link(account).click();
				await button(logout).click();

				await signInAs(owner);
				await link(list).click();
				await check(list);
				const user = page.getByRole('region', { name: email });
				await expect(user).toContainText('Maja Eksempel');
				await user.getByRole('button', { name: da ? 'Log ud på alle enheder' : 'Sign out everywhere' }).click();
				await expect(page.getByRole('status')).toBeVisible();
				await user.getByText(da ? 'Luk konto' : 'Close account').click();
				await user.getByRole('checkbox').check();
				await check(list);
				await button(da ? 'Luk nu' : 'Close now').click();
				await expect(user).toContainText(da ? 'Lukket' : 'Closed');
				await expect(user.getByRole('button')).toHaveCount(0);
				await check(list);
				await link(account).click();
				await button(logout).click();

				await signInAs(`ida-${randomUUID()}@example.invalid`);
				await page.getByText(da ? 'Slet min konto' : 'Delete my account', { exact: true }).click();
				await page.getByRole('checkbox').check();
				await check(account);
				await button(da ? 'Slet nu' : 'Delete now').click();
				await check(login);
			});
		}
	});
}
