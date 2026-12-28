import {
	DATABASE_URL,
	ENTRY_RETENTION_DAYS,
	PGDATABASE,
	PGHOST,
	PGPASSWORD,
	PGPORT,
	PGUSER
} from '$app/env/private';
import { Pool } from 'pg';

type Entry = { submission_id: string; name: string; email: string; created_at: Date };

const migrations = [{
	version: 1,
	sql: `
		CREATE TABLE registration_entries (
			submission_id uuid PRIMARY KEY,
			name text NOT NULL,
			email text NOT NULL,
			created_at timestamptz NOT NULL DEFAULT now()
		);
		CREATE INDEX registration_entries_created_at ON registration_entries (created_at);
		CREATE TABLE team_sessions (
			token_hash text PRIMARY KEY,
			expires_at timestamptz NOT NULL
		);
	`
}];

let connection: Pool | undefined;

export function database() {
	if (!DATABASE_URL && !PGDATABASE) {
		throw new Error('Set DATABASE_URL or the PostgreSQL connection settings before starting the app');
	}
	if (!connection) {
		const parameters = DATABASE_URL ? { connectionString: DATABASE_URL } : {
			host: PGHOST,
			port: PGPORT ? Number(PGPORT) : undefined,
			user: PGUSER,
			database: PGDATABASE,
			password: PGPASSWORD
		};
		connection = new Pool({ ...parameters, max: 5 });
		connection.on('error', () => console.error('An idle registration database connection closed'));
	}
	return connection;
}

function retentionDays() {
	const days = Number(ENTRY_RETENTION_DAYS ?? 90);
	if (!Number.isSafeInteger(days) || days < 1 || days > 3650) {
		throw new Error('ENTRY_RETENTION_DAYS must be a whole number between 1 and 3650');
	}
	return days;
}

export async function migrate() {
	const client = await database().connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtext('registration_migrations'))");
		await client.query('CREATE TABLE IF NOT EXISTS registration_migrations (version integer PRIMARY KEY)');
		const { rows } = await client.query<{ version: number }>('SELECT version FROM registration_migrations');
		const applied = new Set(rows.map(({ version }) => version));
		for (const migration of migrations) {
			if (applied.has(migration.version)) continue;
			await client.query(migration.sql);
			await client.query('INSERT INTO registration_migrations VALUES ($1)', [migration.version]);
		}
		await client.query('COMMIT');
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
}

export async function insertEntry(submission: string, name: string, email: string) {
	await database().query(
		'INSERT INTO registration_entries (submission_id, name, email) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
		[submission, name, email]
	);
}

export async function listEntries() {
	await deleteExpiredEntries();
	const { rows } = await database().query<Entry>(
		`SELECT submission_id, name, email, created_at FROM registration_entries
		 WHERE created_at >= now() - make_interval(days => $1::integer)
		 ORDER BY created_at DESC, submission_id`,
		[retentionDays()]
	);
	return rows;
}

async function deleteExpiredEntries() {
	await database().query(
		'DELETE FROM registration_entries WHERE created_at < now() - make_interval(days => $1::integer)',
		[retentionDays()]
	);
}

export async function purgeExpired() {
	await deleteExpiredEntries();
	await database().query('DELETE FROM team_sessions WHERE expires_at <= now()');
}
