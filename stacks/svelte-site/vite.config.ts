import { readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// The build fails on a link to a page, file or heading that is not in the site.
	// Paths start at the top of the site: the page for an unknown address is shown at any depth.
	plugins: [
		sveltekit({ preprocess: vitePreprocess(), adapter: adapter(), paths: { relative: false } }),
		{
			name: 'preview-redirects',
			configurePreviewServer(server) {
				const redirects = JSON.parse(readFileSync('.svelte-kit/redirects.json', 'utf8'));
				server.middlewares.use((request, response, next) => {
					const to = redirects[request.url ?? ''];
					if (to) response.writeHead(301, { location: to }).end();
					else next();
				});
			}
		}
	],
	test: { include: ['src/**/*.test.ts'] }
});
