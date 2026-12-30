import { expect, test as base, type APIRequestContext } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { Pool } from 'pg';
import { startMailServer } from './mail-server.js';

export const owner = 'ejer@example.invalid';
export const origin = 'http://127.0.0.1:3917';
export const secret = randomBytes(32).toString('base64url');
export let mail: Awaited<ReturnType<typeof startMailServer>>;
export let logs = '';
let databaseURL: string;

function docker(...args: string[]) {
	return execFileSync('docker', args, { encoding: 'utf8' }).trim();
}

// Give the server only local test settings, even if the developer has a .env file.
export async function serve(port: number, publicOrigin: string, behindGateway = false) {
	const env = {
		HOST: '127.0.0.1', PORT: String(port), ORIGIN: publicOrigin,
		OWNER_EMAIL: owner, BETTER_AUTH_SECRET: secret, DATABASE_URL: databaseURL,
		CONTACT_PROJECT: 'demo-app', ACCOUNT_FROM: 'login@example.invalid',
		AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test',
		AWS_REGION: 'eu-central-1', AWS_ENDPOINT_URL_SESV2: 'http://127.0.0.1:' + mail.port,
		...(behindGateway && { ADDRESS_HEADER: 'x-forwarded-for', XFF_DEPTH: '1' })
	};
	const image = process.env.ACCOUNT_IMAGE;
	const name = 'accounts-' + randomUUID();
	const child = image
		? spawn('docker', ['run', '--pull=never', '--rm', '--name', name, '--network', 'host',
			'--read-only', '--tmpfs', '/tmp', '--user', '1000:1000', '--cap-drop', 'ALL',
			'--security-opt', 'no-new-privileges', ...Object.keys(env).flatMap(key => ['-e', key]), image],
			{ env: { ...process.env, ...env } })
		: spawn(process.execPath, ['build/index.js'], { env });
	for (const stream of [child.stderr, child.stdout]) stream.on('data', chunk => logs += chunk.toString());
	const stop = async () => {
		if (child.exitCode !== null) return;
		const done = once(child, 'close');
		if (image) docker('kill', name);
		else child.kill('SIGKILL');
		await done;
	};
	for (let i = 0; i < 200 && child.exitCode === null; i++) {
		const response = await fetch('http://127.0.0.1:' + port, { redirect: 'manual' }).catch(() => null);
		if (response?.ok) return stop;
		await setTimeout(100);
	}
	await stop();
	throw new Error('The local app did not start');
}

export const test = base.extend<{ db: Pool }, { cluster: Pool }>({
	cluster: [async ({}, use) => {
		const password = randomBytes(20).toString('hex');
		const id = docker('run', '--pull=never', '-d', '--rm', '--tmpfs', '/var/lib/postgresql', '-p', '127.0.0.1::5432',
			'-e', 'POSTGRES_PASSWORD=' + password, 'postgres:18-alpine');
		try {
			const address = docker('port', id, '5432/tcp');
			databaseURL = `postgresql://postgres:${password}@${address}/postgres`;
			await expect.poll(() => docker('exec', id, 'sh', '-c', 'pg_isready -h 127.0.0.1 || true'),
				{ timeout: 15000 }).toContain('accepting connections');
			const db = new Pool({ connectionString: databaseURL });
			mail = await startMailServer();
			try {
				const stop = await serve(3917, origin);
				try {
					await use(db);
				} finally {
					await stop();
				}
			} finally {
				await mail.stop();
				await db.end();
			}
		} finally {
			docker('rm', '-fv', id);
		}
	}, { scope: 'worker', timeout: 60000 }],
	db: [async ({ cluster }, use) => {
		await cluster.query('TRUNCATE "user", verification, attempts CASCADE');
		mail.mails.length = 0;
		mail.refuse = false;
		await use(cluster);
	}, { auto: true }]
});

export async function codeFor(email: string) {
	const message = mail.mails.findLast(m => m.Destination.ToAddresses[0] === email);
	const code = message?.content.match(/(?:kode er|code is) (\d{8})/)?.[1];
	if (!code) throw new Error('No code in the local mailbox');
	return code;
}

export function post(client: APIRequestContext, path: string, form: Record<string, string>, from = origin) {
	return client.post(path, { headers: { origin: from, accept: 'text/html' }, form, maxRedirects: 0 });
}
