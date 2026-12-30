import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const script = fileURLToPath(new URL('./photo.mjs', import.meta.url));
const placeholder = fileURLToPath(new URL('../static/pladsholder.png', import.meta.url));

async function site(t) {
	const root = await mkdtemp(join(tmpdir(), 'svelte-site-photo-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, 'static'));
	return root;
}

function photo(root, ...args) {
	return exec(process.execPath, [script, ...args], { cwd: root });
}

test('cli: requires a file and a safe output name', async (t) => {
	const root = await site(t);
	await assert.rejects(photo(root, placeholder), { code: 1, stderr: /Usage: npm run photo/ });
	for (const name of ['../escaped', 'nested/photo', 'nested\\photo', 'photo.webp']) {
		await assert.rejects(photo(root, placeholder, name), { code: 1, stderr: /Choose a name/ });
	}
	assert.deepEqual(await readdir(root), ['static']);
	assert.deepEqual(await readdir(join(root, 'static')), []);
});

test('cli: refuses existing output files and dangling links', async (t) => {
	const root = await site(t);
	const existing = join(root, 'static', 'taken.webp');
	await writeFile(existing, 'original');
	await symlink(join(root, 'outside.webp'), join(root, 'static', 'linked.webp'));
	for (const name of ['taken', 'linked']) {
		await assert.rejects(photo(root, placeholder, name), { code: 1, stderr: /already exists/ });
	}
	assert.equal(await readFile(existing, 'utf8'), 'original');
	assert.deepEqual(await readdir(root), ['static']);
	assert.deepEqual((await readdir(join(root, 'static'))).sort(), ['linked.webp', 'taken.webp']);
});

test('cli: refuses to publish through a linked static directory', async (t) => {
	const root = await site(t);
	const output = join(root, 'static');
	const outside = join(root, 'outside');
	await rm(output, { recursive: true });
	await mkdir(outside);
	await symlink(outside, output, 'dir');
	await assert.rejects(photo(root, placeholder, 'photo'), { code: 1, stderr: /static must be a directory/ });
	assert.deepEqual(await readdir(outside), []);
});

test('cli: rejects unsupported content even with a photo extension', async (t) => {
	const root = await site(t);
	const input = join(root, 'picture.png');
	await writeFile(input, 'GIF89a');
	await assert.rejects(photo(root, input, 'photo'), { code: 1, stderr: /Choose a JPEG, PNG or WebP/ });
	assert.deepEqual(await readdir(join(root, 'static')), []);
});

async function webp(root, name) {
	const bytes = await readFile(join(root, 'static', `${name}.webp`));
	assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
	assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
	assert.ok(bytes.length <= 200_000, `WebP was ${bytes.length} bytes`);
	return bytes;
}

test('browser: compresses JPEG, PNG and WebP while preserving the displayed aspect and omitting EXIF', async (t) => {
	const root = await site(t);
	const { chromium } = await import('@playwright/test');
	const browser = await chromium.launch();
	t.after(() => browser.close());
	const page = await browser.newPage({ offline: true });

	const inspect = (bytes) => page.evaluate(async (base64) => {
		const data = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
		const image = await createImageBitmap(new Blob([data], { type: 'image/webp' }));
		const canvas = document.createElement('canvas');
		canvas.width = 1;
		canvas.height = 1;
		const context = canvas.getContext('2d');
		const pixel = (x, y) => {
			context.drawImage(image, Math.floor(image.width * x), Math.floor(image.height * y), 1, 1, 0, 0, 1, 1);
			return Array.from(context.getImageData(0, 0, 1, 1).data);
		};
		return { size: [image.width, image.height], topRight: pixel(0.85, 0.15), bottomLeft: pixel(0.15, 0.85) };
	}, bytes.toString('base64'));

	await photo(root, placeholder, 'placeholder');
	assert.deepEqual((await inspect(await webp(root, 'placeholder'))).size, [1200, 630]);
	await photo(root, join(root, 'static', 'placeholder.webp'), 'copy');
	assert.deepEqual((await inspect(await webp(root, 'copy'))).size, [1200, 630]);

	const syntheticJpeg = await page.evaluate(() => {
		const canvas = document.createElement('canvas');
		canvas.width = 1400;
		canvas.height = 900;
		const context = canvas.getContext('2d');
		const pixels = context.createImageData(canvas.width, canvas.height);
		let seed = 42;
		for (let index = 0; index < pixels.data.length; index += 4) {
			seed = Math.imul(seed, 1664525) + 1013904223;
			pixels.data[index] = (seed >>> 24) & 255;
			pixels.data[index + 1] = (seed >>> 16) & 255;
			pixels.data[index + 2] = (seed >>> 8) & 255;
			pixels.data[index + 3] = 255;
		}
		context.putImageData(pixels, 0, 0);
		context.fillStyle = '#ff0000';
		context.fillRect(0, 0, 350, 225);
		context.fillStyle = '#0000ff';
		context.fillRect(1050, 675, 350, 225);
		return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
	});
	const jpeg = Buffer.from(syntheticJpeg, 'base64');
	// A JPEG APP1 segment setting EXIF orientation to 6 (90 degrees clockwise).
	const orientation = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
	const input = join(root, 'synthetic.jpg');
	assert.ok(jpeg.length > 200_000);
	await writeFile(input, Buffer.concat([jpeg.subarray(0, 2), orientation, jpeg.subarray(2)]));
	await photo(root, input, 'oriented');
	const result = await webp(root, 'oriented');
	const { size: [width, height], topRight, bottomLeft } = await inspect(result);
	assert.ok(Math.abs(width - height * 900 / 1400) <= 1, `Unexpected photo size ${width} × ${height}`);
	assert.ok(topRight[0] > 220 && topRight[2] < 40, `Expected red at top right, got ${topRight}`);
	assert.ok(bottomLeft[2] > 220 && bottomLeft[0] < 40, `Expected blue at bottom left, got ${bottomLeft}`);
	for (let offset = 12; offset + 8 <= result.length;) {
		assert.notEqual(result.toString('ascii', offset, offset + 4), 'EXIF');
		const length = result.readUInt32LE(offset + 4);
		offset += 8 + length + length % 2;
	}
	assert.deepEqual((await readdir(join(root, 'static'))).sort(), ['copy.webp', 'oriented.webp', 'placeholder.webp']);
});
