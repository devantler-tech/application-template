// Exercise the built app, including the code Better Auth and SvelteKit supplied.
// Each change is confined to a disposable copy. Require the named assertion to
// fail so a broken build, a missing test or a database outage cannot pass.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const auth = 'chunks/auth.js';
const page = (route = '') => 'entries/pages/' + route + '_page.server.ts.js';
const note = page('note/_id_/');
const account = page('account/');
const owner = page('owner/');
const cookie = 'the public HTTPS cookie';
const attempts = 'verification limit per ';
const expiration = 'codes last five minutes';

const checks = [
	['installer chooses', 'first user has no owner rights', auth, 'email === emailAddress(OWNER_EMAIL)', 'true'],
	['installer chooses', 'owner actions are private', owner, 'const owner = await requireOwner(event);', 'const owner = "";'],
	['guessed private page', 'private read', note, 'if (event.params.id !== user.id) error(404);', 'return event.params.id;'],
	['guessed private page', 'private write', note, 'const id = await author(event);\n\tconst value', 'const id = event.params.id;\n\tconst value'],
	['only one submission', 'code already used', auth, 'successDisposition = "consume"', 'successDisposition = "restore"'],
	[expiration, 'short lifetime', auth, 'expiresIn: 300,\n\t\t\tallowedAttempts', 'expiresIn: 86400,\n\t\t\tallowedAttempts'],
	[expiration, 'code is hidden', auth, 'digest("code:" + code)', 'code'],
	['three mistakes', 'three mistakes', auth, 'allowedAttempts: 3,', 'allowedAttempts: 30,'],
	['one address', 'address send limit', page(), '? 3 : 6', '? 99 : 6'],
	['one sender', 'sender send limit', page(), '? 12 : 20', '? 99 : 20'],
	['behind the gateway', 'own limit per visitor', page(), 'allowed("send", email, getClientAddress())', 'allowed("send", email, "gateway")'],
	[attempts + 'address', 'address verification limit', page(), '? 3 : 6', '? 3 : 99'],
	[attempts + 'sender', 'sender verification limit', page(), '? 12 : 20', '? 12 : 99'],
	['same answers', 'same account answer', page(), 'return { email };',
		`if ((await database().query('SELECT 1 FROM "user" WHERE email = $1', [email])).rowCount) return fail(400, { email }); return { email };`],
	['signing out ends', 'end signed-out session', account, 'await auth.api.signOut', 'false && await auth.api.signOut'],
	['deleting a profile', 'end deleted sessions', account, 'DELETE FROM \\"user\\"', 'SELECT 1 FROM \\"user\\"'],
	...['revoke', 'close'].map(action => ['owner can ' + action, action + ' on every device', owner,
		'DELETE FROM session', 'SELECT 1 FROM session']),
	['owner can close', 'closed stays closed', owner, 'SET closed = true', 'SET closed = false'],
	[cookie, 'scripts cannot read', auth, 'defaultCookieAttributes: {\n\t\t\t\thttpOnly: true', 'defaultCookieAttributes: { httpOnly: false'],
	[cookie, 'never over HTTP', auth, 'useSecureCookies: secureOrigin(ORIGIN)', 'useSecureCookies: false'],
	[cookie, 'same site only', auth, 'sameSite: "strict"', 'sameSite: "lax"'],
	['another site', 'refuse cross-site changes', 'chunks/internal.js', 'csrf_trusted_origins: []',
		'csrf_trusted_origins: ["https://other.example.invalid"]'],
	['no secrets', 'private log contents', auth, 'console.error("Mail delivery failed",', 'console.error("Mail delivery failed", reason,']
];

// The test must start the changed build, even if an image was used earlier.
delete process.env.ACCOUNT_IMAGE;
const dir = mkdtempSync('.svelte-kit/safety-');
let failures = 0;
try {
	for (const file of ['build', 'e2e', 'playwright.config.ts']) cpSync(file, dir + '/' + file, { recursive: true });
	for (const [title, assertion, path, before, after] of checks) {
		const file = dir + '/build/server/' + path;
		const original = readFileSync(file, 'utf8');
		if (original.split(before).length !== 2) throw new Error('Review the change for ' + assertion);
		writeFileSync(file, original.replace(before, () => after));
		const result = spawnSync(process.execPath, [
			resolve('node_modules/@playwright/test/cli.js'), 'test', 'safety.spec.ts',
			'--project=wide', '--grep', title, '--reporter=json'
		], { cwd: dir, encoding: 'utf8' });
		writeFileSync(file, original);
		const report = JSON.parse(result.stdout);
		const errors = report.suites.flatMap(s => s.specs.flatMap(spec => spec.tests.flatMap(
			test => test.results.flatMap(r => r.errors)
		)));
		if (result.status !== 1 || report.stats.unexpected !== 1 ||
			!errors.some(e => e.message?.includes('Error: ' + assertion))) {
			const locations = errors.map(e => e.location?.line).filter(Boolean);
			console.error('Expected the test to fail on ' + assertion, report.stats, locations);
			failures++;
			continue;
		}
		console.log('Caught missing safeguard: ' + assertion);
	}
} finally {
	rmSync(dir, { recursive: true });
}
if (failures) process.exitCode = 1;
