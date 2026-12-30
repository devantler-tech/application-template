import {
	DATABASE_URL,
	PGDATABASE,
	PGHOST,
	PGPASSWORD,
	PGPORT,
	PGUSER
} from '$app/env/private';
import { Pool, type PoolClient } from 'pg';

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
		connection.on('error', () => console.error('An idle database connection closed'));
	}
	return connection;
}

export async function transaction(work: (client: PoolClient) => Promise<void>) {
	const client = await database().connect();
	try {
		await client.query('BEGIN');
		await work(client);
		await client.query('COMMIT');
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
}
