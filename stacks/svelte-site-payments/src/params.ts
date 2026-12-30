import { defineParams } from '@sveltejs/kit/params';
import { findPage } from '#lib/site.js';

const matches = (id: string) => (path: string) =>
	findPage(`/${path.replace(/\/$/, '')}/`)?.id === id ? path : undefined;

export const params = defineParams({ contact: matches('contact'), shop: matches('shop') });
