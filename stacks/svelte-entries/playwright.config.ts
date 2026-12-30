import { defineConfig } from '@playwright/test';
import { screens } from './e2e/screens.js';

const external = process.env.REGISTRATION_BASE_URL;
const baseURL = external ?? 'http://127.0.0.1:3000';

export default defineConfig({
	testDir: 'e2e',
	workers: 1,
	use: { baseURL },
	projects: screens,
	webServer: external ? undefined : {
		command: 'npm start',
		url: baseURL,
		env: { HOST: '127.0.0.1', PORT: '3000', ORIGIN: baseURL }
	}
});
