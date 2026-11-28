// Builds the double-click Budget app as a Node "single executable application":
//   Windows -> dist/Budget.exe   (icon, no console window)
//   macOS   -> dist/Budget       (ad-hoc signed)
//   Linux   -> dist/Budget
// Run `npm run build` first. Uses the Node that runs this script, so build with Node 22.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const isWin = process.platform === 'win32';
const isMac = process.platform === 'darwin';

const dist = path.join(root, 'dist');
const work = path.join(dist, 'sea');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });

// --- assets: every file of the SvelteKit build, plus a package.json marking it as ES modules
const buildDir = path.join(root, 'build');
if (!fs.existsSync(path.join(buildDir, 'index.js'))) throw new Error('Run `npm run build` first.');

const assets = {};
const files = [];
const walk = (dir) => {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(full);
		else {
			const rel = path.relative(root, full).split(path.sep).join('/');
			assets[rel] = full;
			files.push(rel);
		}
	}
};
walk(buildDir);

const write = (name, content) => {
	const p = path.join(work, name);
	fs.writeFileSync(p, content);
	return p;
};
assets['package.json'] = write('package.json', JSON.stringify({ type: 'module' }));
files.push('package.json');
assets['files.json'] = write('files.json', JSON.stringify(files));
assets['version.txt'] = write('version.txt', pkg.version);

const blob = path.join(work, 'sea-prep.blob');
const config = write(
	'sea-config.json',
	JSON.stringify({
		main: path.join(root, 'desktop', 'launcher.cjs'),
		output: blob,
		disableExperimentalSEAWarning: true,
		assets
	})
);
execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });

// --- copy this Node binary and inject the app into it
const exe = path.join(dist, isWin ? 'Budget.exe' : 'Budget');
fs.rmSync(exe, { force: true });
fs.copyFileSync(process.execPath, exe);
fs.chmodSync(exe, 0o755);

if (isMac) execFileSync('codesign', ['--remove-signature', exe], { stdio: 'inherit' });

if (isWin) {
	const rceditModule = require('rcedit');
	const rcedit = rceditModule.rcedit ?? rceditModule;
	await rcedit(exe, {
		icon: path.join(root, 'desktop', 'icon.ico'),
		'file-version': pkg.version,
		'product-version': pkg.version,
		'version-string': {
			ProductName: 'Budget',
			FileDescription: 'Budget',
			OriginalFilename: 'Budget.exe',
			InternalName: 'Budget',
			CompanyName: 'yelrambob',
			LegalCopyright: ''
		}
	});
}

const { inject } = require('postject');
await inject(exe, 'NODE_SEA_BLOB', fs.readFileSync(blob), {
	sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
	machoSegmentName: isMac ? 'NODE_SEA' : undefined
});

if (isWin) {
	// Mark it as a windowed (GUI) program so double-clicking doesn't open a console window.
	const buf = fs.readFileSync(exe);
	const pe = buf.readUInt32LE(0x3c);
	if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('Not a PE file');
	const subsystemOffset = pe + 24 + 68;
	buf.writeUInt16LE(2, subsystemOffset); // IMAGE_SUBSYSTEM_WINDOWS_GUI
	fs.writeFileSync(exe, buf);
}

if (isMac) execFileSync('codesign', ['--sign', '-', exe], { stdio: 'inherit' });

fs.rmSync(work, { recursive: true, force: true });
console.log(`Built ${path.relative(root, exe)} (Budget ${pkg.version})`);
