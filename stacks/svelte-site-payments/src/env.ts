import { defineEnvVars } from '@sveltejs/kit/env';

const text = { schema: (value: string | undefined) => value ?? '' };

export const variables = defineEnvVars({
	CONTACT_TO: text,
	CONTACT_PROJECT: text,
	SMTP_URL: text,
	SMTP_FROM: text,
	STRIPE_KEY: text,
	STRIPE_WEBHOOK_SECRET: text
});
