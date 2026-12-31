import { expect, test } from '@playwright/test';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';

let folder: string;
let pool: Pool;

test.beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), 'registrations-'));
	pool = new Pool({ connectionString: process.env.DATABASE_URL });
});

test.afterEach(async () => {
	await pool.end();
	await rm(folder, { recursive: true, force: true });
});

function exportFile(settings: NodeJS.ProcessEnv = {}) {
	const file = join(folder, 'registrations.csv');
	const env = { ...process.env, REGISTRATIONS_EXPORT_FILE: file, ...settings };
	return new Promise<{ file: string; code: unknown; output: string }>((done) => {
		execFile(process.execPath, ['build/index.js'], { env, timeout: 20_000 }, (error, stdout, stderr) => {
			done({ file, code: error ? error.code : 0, output: stdout + stderr });
		});
	});
}

test('the command writes the same file as the team downloads', async ({ page }) => {
	await pool.query(
		`INSERT INTO registration_entries (submission_id, name, email, created_at)
		 VALUES ($1, 'Søren Ærø', 'soeren@example.invalid', now()),
		        ($2, 'Ada', 'ada@example.invalid', now()),
		        ($3, 'Expired record', 'old@example.invalid', now() - interval '100 days')`,
		[randomUUID(), randomUUID(), randomUUID()]
	);
	const { file, code, output } = await exportFile();
	expect(code).toBe(0);
	expect(output).toMatch(/^Registrations written: \d+\n$/);

	const key = process.env.TEAM_ACCESS_KEY;
	if (!key) throw new Error('The browser tests require TEAM_ACCESS_KEY for the isolated fixture');
	await page.goto('/team/login');
	await page.getByLabel('Team access key').fill(key);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('heading', { name: 'Registrations' })).toBeVisible();
	const download = await page.request.get('/team/export');
	const written = await readFile(file);
	expect(written.equals(await download.body())).toBe(true);
	const text = written.toString('utf8');
	expect(text).toContain('"Søren Ærø","soeren@example.invalid"');
	expect(text).toContain('"Ada","ada@example.invalid"');
	expect(text).not.toContain('old@example.invalid');
	expect(text.trimEnd().split('\r\n')).toHaveLength(Number(output.match(/\d+/)?.[0]) + 1);
});

test('without registrations the file has only its header', async () => {
	const schema = 'empty_' + randomUUID().replaceAll('-', '');
	await pool.query(`CREATE SCHEMA ${schema}`);
	try {
		const { file, code, output } = await exportFile({ PGOPTIONS: '-c search_path=' + schema });
		expect(code).toBe(0);
		expect(output).toBe('Registrations written: 0\n');
		expect(await readFile(file, 'utf8')).toBe('\uFEFFName,Email,Received\r\n');
	} finally {
		await pool.query(`DROP SCHEMA ${schema} CASCADE`);
	}
});

test('a stopped database gives an error and no file', async () => {
	const { code } = await exportFile({ DATABASE_URL: 'postgres://registrations@127.0.0.1:1/registrations' });
	expect(code).toBe(1);
	expect(await readdir(folder)).toEqual([]);
});
