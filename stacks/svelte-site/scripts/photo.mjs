#!/usr/bin/env node
import { link, lstat, mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const maximumBytes = 200_000;
const maximumEdge = 1_920;

function photoType(bytes) {
	if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
	if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
	if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
	throw new Error('Choose a JPEG, PNG or WebP photo.');
}

export async function encodePhoto(bytes, page) {
	const type = photoType(bytes);
	const { chromium } = await import('@playwright/test');
	const browser = page ? undefined : await chromium.launch();
	try {
		page ??= await browser.newPage({ offline: true });
		return await page.evaluate(async ({ base64, type, maximumBytes, maximumEdge }) => {
			const binary = atob(base64);
			const bytes = new Uint8Array(binary.length);
			for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
			const input = new Blob([bytes], { type });
			const source = await createImageBitmap(input, { imageOrientation: 'from-image' });
			const canvas = document.createElement('canvas');
			const context = canvas.getContext('2d');
			if (!context) throw new Error('Chromium could not create a canvas.');

			// Resize the oriented pixels without upscaling. Try lower quality before resizing again.
			const longestEdge = Math.max(source.width, source.height);
			for (let edge = Math.min(maximumEdge, longestEdge); edge >= 1; edge = Math.floor(edge * 0.75)) {
				canvas.width = Math.max(1, Math.round(source.width * edge / longestEdge));
				canvas.height = Math.max(1, Math.round(source.height * edge / longestEdge));
				context.imageSmoothingQuality = 'high';
				context.drawImage(source, 0, 0, canvas.width, canvas.height);
				for (const quality of [0.85, 0.75, 0.65, 0.55]) {
					// Encoding the canvas copies pixels and leaves the source metadata behind.
					const webp = await new Promise((done) => canvas.toBlob(done, 'image/webp', quality));
					if (webp?.type !== 'image/webp') throw new Error('Chromium could not encode a WebP photo.');
					if (webp.size <= maximumBytes) {
						return {
							width: canvas.width,
							height: canvas.height,
							bytes: Array.from(new Uint8Array(await webp.arrayBuffer()))
						};
					}
				}
			}
			throw new Error(`The photo could not fit in ${maximumBytes} bytes.`);
		}, { base64: bytes.toString('base64'), type, maximumBytes, maximumEdge });
	} finally {
		await browser?.close();
	}
}

async function publishPhoto(folder, destination, bytes) {
	const staging = await mkdtemp(join(folder, '.photo-'));
	const pending = join(staging, 'photo.webp');
	try {
		await writeFile(pending, bytes);
		// Publish only the finished file. A concurrent command or symlink at the destination wins.
		await link(pending, destination);
	} finally {
		try {
			await unlink(pending);
		} catch (error) {
			if (error.code !== 'ENOENT') throw error;
		} finally {
			await rmdir(staging);
		}
	}
}

async function main(args) {
	const [file, name] = args;
	if (args.length !== 2 || !file || !name) throw new Error('Usage: npm run photo -- <file> <name>');
	if (!/^[a-z0-9][a-z0-9_-]{0,199}$/i.test(name)) {
		throw new Error('Choose a name starting with a letter or digit and using only letters, digits, hyphens or underscores.');
	}

	const folder = resolve('static');
	if (!(await lstat(folder)).isDirectory()) throw new Error('static must be a directory in this site.');
	const address = `static/${name}.webp`;
	const destination = join(folder, `${name}.webp`);
	const existing = await lstat(destination).catch((error) => {
		if (error.code !== 'ENOENT') throw error;
		return null;
	});
	if (existing) throw new Error(`${address} already exists. Choose another name.`);

	const input = await readFile(file);
	const { width, height, bytes } = await encodePhoto(input);
	const webp = Buffer.from(bytes);
	try {
		await publishPhoto(folder, destination, webp);
	} catch (error) {
		if (error.code !== 'EEXIST') throw error;
		throw new Error(`${address} already exists. Choose another name.`);
	}
	console.log(`Wrote ${address} (${width} × ${height}, ${webp.length} bytes).`);
}

if (import.meta.main) {
	try {
		await main(process.argv.slice(2));
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}
