import { defineConfig } from '@playwright/test';

const external = process.env.REGISTRATION_BASE_URL;
const baseURL = external ?? 'http://127.0.0.1:3000';

export default defineConfig({
	testDir: 'e2e',
	workers: 1,
	use: { baseURL },
	projects: [
		{ name: 'wide', use: { viewport: { width: 1200, height: 800 } } },
		{ name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
	],
	webServer: external ? undefined : {
		command: 'npm start',
		url: baseURL,
		env: { HOST: '127.0.0.1', PORT: '3000', ORIGIN: baseURL }
	}
});
