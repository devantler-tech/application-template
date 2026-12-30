import { defineConfig } from '@playwright/test';
import config from './playwright.config';

// `npm run look` and `npm run share` make pictures of the finished site, with the browser and the site that the tests use.
export default defineConfig({ ...config, testMatch: ['look.ts', 'share.ts'], reporter: 'list' });
