import { defineEnvVars } from '@sveltejs/kit/env';

const optional = { schema: (value: string | undefined) => value };

export const variables = defineEnvVars({
	DATABASE_URL: optional,
	PGHOST: optional,
	PGPORT: optional,
	PGUSER: optional,
	PGDATABASE: optional,
	PGPASSWORD: optional,
	ENTRY_RETENTION_DAYS: optional,
	REGISTRATIONS_EXPORT_FILE: optional,
	TEAM_ACCESS_KEY: optional
});
