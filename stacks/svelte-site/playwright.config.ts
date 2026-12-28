import { defineConfig, devices } from '@playwright/test';

// SITE_BASE_URL points the tests at a running site, such as the built image.
const external = process.env.SITE_BASE_URL;
const baseURL = external ?? 'http://127.0.0.1:4173';

export default defineConfig({
	testDir: 'e2e',
	forbidOnly: Boolean(process.env.CI),
	// One page at a time, so that the loading times are not measured against each other.
	workers: 1,
	use: { baseURL },
	projects: [
		{ name: 'computer', use: devices['Desktop Chrome'] },
		{ name: 'phone', use: devices['Pixel 7'] }
	],
	webServer: external ? undefined : { command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort', url: baseURL }
});
