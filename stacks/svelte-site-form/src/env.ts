import { defineEnvVars } from '@sveltejs/kit/env';

const text = { schema: (value: string | undefined) => value ?? '' };

export const variables = defineEnvVars({
	CONTACT_TO: text,
	CONTACT_FROM: text,
	SMTP_HOST: text,
	SMTP_PORT: text,
	SMTP_USER: text,
	SMTP_PASSWORD: text
});
