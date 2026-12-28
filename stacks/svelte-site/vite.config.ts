import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// The build fails on a link to a page, file or heading that is not in the site.
	plugins: [sveltekit({ preprocess: vitePreprocess(), adapter: adapter() })],
	test: { include: ['src/**/*.test.ts'] }
});
