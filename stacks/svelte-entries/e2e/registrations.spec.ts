import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

function fixture(name: string) {
	const value = process.env[name];
	if (!value) throw new Error(`The browser tests require ${name} for the isolated fixture`);
	return value;
}

async function query(sql: string, values: string[] = []) {
	const connectionString = process.env.DATABASE_URL;
	if (!connectionString) fixture('PGDATABASE');
	const pool = new Pool({ connectionString });
	try {
		return await pool.query(sql, values);
	} finally {
		await pool.end();
	}
}

async function accessible(page: Page) {
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations).toEqual([]);
}

test('the team sees each submission once and can export retained records', async ({ page }) => {
	await page.goto('/');
	await accessible(page);
	await page.getByLabel('Name', { exact: true }).fill(' ');
	await page.getByLabel('Email address').fill('soeren@example.invalid');
	await page.getByRole('button', { name: 'Send registration' }).click();
	await expect(page.getByRole('alert')).toHaveText('Check the marked fields.');
	await accessible(page);

	const submission = await page.locator('input[name="submission"]').inputValue();
	const name = 'Søren Ærø ' + submission.slice(0, 8);
	await page.getByLabel('Name', { exact: true }).fill(name);
	const origin = new URL(page.url()).origin;
	await page.getByRole('button', { name: 'Send registration' }).click();
	await expect(page.getByRole('status')).toHaveText('Your registration was received.');
	await accessible(page);

	const repeat = await page.request.post('/', {
		form: { submission, name, email: 'soeren@example.invalid' },
		headers: { origin, accept: 'text/html' },
		maxRedirects: 0
	});
	expect(repeat.status()).toBe(303);
	const expired = randomUUID();
	await query(
		`INSERT INTO registration_entries (submission_id, name, email, created_at)
		 VALUES ($1, '=2+2', 'formula@example.invalid', now()),
		        ($2, 'Expired record', 'old@example.invalid', now() - interval '100 days')`,
		[randomUUID(), expired]
	);

	for (const path of ['/team', '/team/export']) {
		const locked = await page.request.get(path, { maxRedirects: 0 });
		expect(locked.status()).toBe(303);
		expect(locked.headers()['location']).toBe('/team/login');
		expect(await locked.text()).not.toContain(name);
	}
	await page.getByRole('link', { name: 'Team area' }).click();
	await expect(page.getByRole('heading', { name: 'Team sign-in' })).toBeVisible();
	await accessible(page);
	await page.getByLabel('Team access key').fill(fixture('TEAM_ACCESS_KEY'));
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('heading', { name: 'Registrations' })).toBeVisible();
	await expect(page.getByRole('cell', { name })).toHaveCount(1);
	await expect(page.getByText('Expired record')).toHaveCount(0);
	expect((await query('SELECT 1 FROM registration_entries WHERE submission_id = $1', [expired])).rowCount).toBe(0);
	await accessible(page);

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('link', { name: 'Download CSV' }).click()
	]);
	expect(download.suggestedFilename()).toBe('registrations.csv');
	const rows = await readFile(await download.path(), 'utf8');
	expect(rows).toContain('"' + name + '","soeren@example.invalid"');
	expect(rows).toContain('"\'=2+2","formula@example.invalid"');
	expect(rows).not.toContain('old@example.invalid');
	await page.getByRole('button', { name: 'Sign out' }).click();
	expect((await page.request.get('/team/export', { maxRedirects: 0 })).status()).toBe(303);
});

test('no page replaces what a visitor typed while it was loading', async ({ page }) => {
	for (const path of ['/', '/team/login']) {
		await page.goto(path);
		// A page that sends no script has nothing that could take over its fields.
		await expect(page.locator('script, link[rel="modulepreload"]')).toHaveCount(0);
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a browser can submit the public form', async ({ page }) => {
		await page.goto('/');
		await page.getByLabel('Name', { exact: true }).fill('Ada');
		await page.getByLabel('Email address').fill('ada@example.invalid');
		await page.getByRole('button', { name: 'Send registration' }).click();
		await expect(page.getByRole('status')).toHaveText('Your registration was received.');
	});
});
