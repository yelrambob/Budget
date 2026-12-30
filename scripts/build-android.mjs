// Packs the built server for the Android app: android/app/src/main/assets/server.zip
// Run `npm run build` first. (`npm run android:server` does both.)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist', 'android-server');
const zip = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'server.zip');

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'android', 'node'), out, { recursive: true });
// The phone reads files straight from its own storage: no need for source maps or compressed copies.
fs.cpSync(path.join(root, 'build'), path.join(out, 'build'), {
	recursive: true,
	filter: (f) => !/\.(map|gz|br)$/.test(f)
});

const wasm = path.join(root, 'node_modules', 'node-sqlite3-wasm');
fs.mkdirSync(path.join(out, 'sqlite-wasm'));
fs.copyFileSync(path.join(wasm, 'dist', 'node-sqlite3-wasm.js'), path.join(out, 'sqlite-wasm', 'node-sqlite3-wasm.cjs'));
fs.copyFileSync(path.join(wasm, 'dist', 'node-sqlite3-wasm.wasm'), path.join(out, 'sqlite-wasm', 'node-sqlite3-wasm.wasm'));
fs.copyFileSync(path.join(wasm, 'LICENSE'), path.join(out, 'sqlite-wasm', 'LICENSE'));
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ type: 'module' }));

// Point the server at our stand-in for node:sqlite.
let replaced = 0;
const server = path.join(out, 'build', 'server');
for (const rel of fs.readdirSync(server, { recursive: true })) {
	const file = path.join(server, rel);
	if (!file.endsWith('.js')) continue;
	const code = fs.readFileSync(file, 'utf8');
	const shim = path.relative(path.dirname(file), path.join(out, 'sqlite.mjs')).split(path.sep).join('/');
	const patched = code.replace(/((?:from|import)\s*)(['"])node:sqlite\2/g, (_, keyword) => (replaced++, `${keyword}'${shim}'`));
	if (/['"]node:sqlite['"]/.test(patched)) throw new Error(`Couldn't replace node:sqlite in ${rel}`);
	if (patched !== code) fs.writeFileSync(file, patched);
}
if (!replaced) throw new Error('node:sqlite was not found in the build. Did the way the database is opened change?');

fs.mkdirSync(path.dirname(zip), { recursive: true });
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
console.log(`Created ${path.relative(root, zip)}`);
