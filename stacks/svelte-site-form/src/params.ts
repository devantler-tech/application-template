import { defineParams } from '@sveltejs/kit/params';
import { findPage } from '#lib/site.js';

export const params = defineParams({
	contact: (path) => (findPage(`/${path.replace(/\/$/, '')}/`)?.id === 'contact' ? path : undefined)
});
