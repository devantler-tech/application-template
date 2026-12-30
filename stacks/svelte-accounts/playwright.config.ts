import { defineConfig } from '@playwright/test';
import { screens } from './e2e/screens.js';

export default defineConfig({
	testDir: 'e2e',
	workers: 1,
	projects: screens,
	use: { baseURL: 'http://127.0.0.1:3917' }
});
