import { defineEnvVars } from '@sveltejs/kit/env';

const text = { schema: (value: string | undefined) => value ?? '' };

export const variables = defineEnvVars({
	CONTACT_TO: text,
	CONTACT_PROJECT: text,
	STRIPE_KEY: text,
	STRIPE_WEBHOOK_SECRET: text
});
