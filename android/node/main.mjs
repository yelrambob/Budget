// Runs Budget on the phone itself. Started by NodeService with the data folder as its argument.
//
// The server only listens on the phone (127.0.0.1), but every other app on the phone can reach
// that address too, so each request must carry a random key that only our own WebView is given.
import './polyfills.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';

const dir = process.argv[2];
const { port, key } = JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8'));

process.on('uncaughtException', (e) => {
	fail(e);
	process.exit(1);
});
process.on('unhandledRejection', (e) => fail(e));

function fail(e) {
	console.error(e);
	try {
		fs.writeFileSync(path.join(dir, 'error.txt'), String(e?.stack ?? e));
	} catch {}
}

process.env.DATA_DIR = path.join(dir, 'data');
process.env.NODE_ENV = 'production';
process.env.BUDGET_ANDROID = '1';

const expected = Buffer.from(`budget_key=${key}`);
const allowed = (req) =>
	(req.headers.cookie ?? '').split(/;\s*/).some((c) => {
		const b = Buffer.from(c);
		return b.length === expected.length && timingSafeEqual(b, expected);
	});

const { handler } = await import('./build/handler.js');

http
	.createServer((req, res) => {
		if (!allowed(req)) {
			res.writeHead(403).end('Open Budget from its app icon.');
			return;
		}
		handler(req, res, () => res.writeHead(404).end('Not found'));
	})
	.listen(port, '127.0.0.1', () => console.log(`Budget is running on port ${port}`));
