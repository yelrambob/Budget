/*
 * Start-up for the double-click Budget app (a Node "single executable application").
 *
 * The SvelteKit server is embedded in the executable. On first run of each version it is
 * unpacked to ~/Budget/app/<version>, then started, and your browser opens on it.
 * Everything you save lives in ~/Budget (budget.db). Double-clicking again while it's
 * running just reopens the browser tab.
 *
 *   Budget --help
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const sea = require('node:sea');

const VERSION = sea.getAsset('version.txt', 'utf8').trim();
const DEFAULT_PORT = 8642;

function parseArgs(argv) {
	const args = { port: DEFAULT_PORT, browser: true, here: false, help: false };
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--port') args.port = Number(argv[++i]);
		else if (a === '--no-browser') args.browser = false;
		else if (a === '--here') args.here = true;
		else if (a === '--help' || a === '-h') args.help = true;
	}
	return args;
}

const args = parseArgs(process.argv.slice(2));
const dataDir = args.here ? process.cwd() : path.join(os.homedir(), 'Budget');
fs.mkdirSync(dataDir, { recursive: true });

// The Windows build has no console window, so output goes to ~/Budget/budget.log
// (and to the terminal too, elsewhere).
const log = fs.createWriteStream(path.join(dataDir, 'budget.log'), { flags: 'a' });
for (const stream of ['stdout', 'stderr']) {
	const orig = process[stream].write.bind(process[stream]);
	process[stream].write = (chunk, ...rest) => {
		log.write(chunk);
		return process.platform === 'win32' ? true : orig(chunk, ...rest);
	};
}

if (args.help) {
	console.log(`Budget ${VERSION}: track bills, income and what's left over. Opens in your browser.

  --port N       port to run on (default ${DEFAULT_PORT})
  --no-browser   don't open a browser automatically
  --here         keep data in the current folder instead of ${path.join(os.homedir(), 'Budget')}`);
	process.exit(0);
}

const url = `http://localhost:${args.port}`;

function openBrowser() {
	if (!args.browser) return;
	const [cmd, cmdArgs] =
		process.platform === 'win32'
			? ['cmd', ['/c', 'start', '', url]]
			: process.platform === 'darwin'
				? ['open', [url]]
				: ['xdg-open', [url]];
	try {
		spawn(cmd, cmdArgs, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
	} catch {}
}

function alreadyRunning() {
	return new Promise((resolve) => {
		const req = http.get(`http://127.0.0.1:${args.port}/api/status`, { timeout: 2000 }, (res) => {
			let body = '';
			res.on('data', (d) => (body += d));
			res.on('end', () => {
				try {
					resolve(JSON.parse(body).app === 'budget');
				} catch {
					resolve(false);
				}
			});
		});
		req.on('error', () => resolve(false));
		req.on('timeout', () => (req.destroy(), resolve(false)));
	});
}

/** Unpack the embedded server files to ~/Budget/app/<version> (once per version). */
function unpack() {
	const target = path.join(dataDir, 'app', VERSION);
	const marker = path.join(target, '.complete');
	if (fs.existsSync(marker)) return target;

	fs.rmSync(target, { recursive: true, force: true });
	const files = JSON.parse(sea.getAsset('files.json', 'utf8'));
	for (const rel of files) {
		const dest = path.join(target, rel);
		fs.mkdirSync(path.dirname(dest), { recursive: true });
		fs.writeFileSync(dest, Buffer.from(sea.getAsset(rel)));
	}
	fs.writeFileSync(marker, VERSION);

	// Remove other versions' files (your data in budget.db is untouched).
	for (const old of fs.readdirSync(path.join(dataDir, 'app'))) {
		if (old !== VERSION) fs.rmSync(path.join(dataDir, 'app', old), { recursive: true, force: true });
	}
	return target;
}

(async () => {
	if (await alreadyRunning()) {
		console.log(`Budget is already running at ${url}`);
		openBrowser();
		return;
	}

	const appDir = unpack();
	process.env.PORT = String(args.port);
	process.env.HOST = process.env.HOST || '0.0.0.0'; // so your phone on the same Wi-Fi can reach it
	process.env.DATA_DIR = dataDir;
	process.env.NODE_ENV = 'production';
	process.env.BUDGET_QUIT = '1'; // show a Quit button (on this computer only)
	// Hide Node's "SQLite is an experimental feature" notice.
	const emitWarning = process.emitWarning;
	process.emitWarning = (warning, ...rest) => {
		const type = typeof rest[0] === 'string' ? rest[0] : rest[0]?.type;
		if (type === 'ExperimentalWarning') return;
		return emitWarning.call(process, warning, ...rest);
	};

	await import(pathToFileURL(path.join(appDir, 'build', 'index.js')).href);
	console.log(`Budget ${VERSION} running at ${url} (data in ${dataDir})`);
	openBrowser();
})().catch((err) => {
	console.error('Budget failed to start:', err);
	process.exit(1);
});
