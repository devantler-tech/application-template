import { rename, rm, writeFile } from 'node:fs/promises';
import { registrationCsv } from './csv.js';
import { listEntries } from './store.js';

/** Writes the file that the team downloads, without a running website. */
export async function exportRegistrations(file: string) {
	const entries = await listEntries();
	const unfinished = file + '.unfinished';
	try {
		await writeFile(unfinished, registrationCsv(entries), { mode: 0o600 });
		await rename(unfinished, file);
	} catch (error) {
		await rm(unfinished, { force: true });
		throw error;
	}
	return entries.length;
}
