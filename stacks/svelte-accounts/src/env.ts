import { defineEnvVars } from '@sveltejs/kit/env';

const setting = { schema: (value: string | undefined) => value ?? '' };

export const variables = defineEnvVars({
	ORIGIN: setting,
	ACCOUNT_FROM: setting,
	OWNER_EMAIL: setting,
	BETTER_AUTH_SECRET: setting,
	CONTACT_PROJECT: setting,
	PGDATABASE: setting,
	PGHOST: setting,
	PGPASSWORD: setting,
	PGPORT: setting,
	PGUSER: setting,
	DATABASE_URL: setting
});
