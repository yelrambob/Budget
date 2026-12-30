// Stands in for node:sqlite, which the Node build for Android is too old to have. Covers the part
// of its API that Budget uses, on top of SQLite compiled to WebAssembly.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { Database } = createRequire(import.meta.url)('./sqlite-wasm/node-sqlite3-wasm.cjs');

const MAX_CACHED = 200;

export class DatabaseSync {
	#db;
	#cache = new Map();

	constructor(file) {
		// The lock is a folder, which stays behind when Android stops the app. Only one copy of
		// Budget ever uses this file, so a lock found at start-up is always a leftover.
		fs.rmSync(`${file}.lock`, { recursive: true, force: true });
		clearWalFlag(file);
		this.#db = new Database(file);
	}

	exec(sql) {
		this.#db.exec(sql);
	}

	// Compiled statements must be freed by hand, so keep one per SQL text and reuse it.
	#compiled(sql) {
		let s = this.#cache.get(sql);
		if (!s) {
			if (this.#cache.size >= MAX_CACHED) this.#clear();
			this.#cache.set(sql, (s = this.#db.prepare(sql)));
		}
		return s;
	}

	#clear() {
		for (const s of this.#cache.values()) s.finalize();
		this.#cache.clear();
	}

	prepare(sql) {
		this.#compiled(sql); // report bad SQL here, like node:sqlite
		return {
			all: (...args) => this.#compiled(sql).all(args),
			// Not the library's get(): it leaves the statement open, which keeps the file locked.
			get: (...args) => this.#compiled(sql).all(args)[0],
			run: (...args) => this.#compiled(sql).run(args)
		};
	}

	close() {
		this.#clear();
		this.#db.close();
	}
}

/**
 * A budget.db from a computer is marked as using write-ahead logging, which this SQLite can't
 * open. With no log file next to it everything is in the main file, so unmarking it is safe.
 */
function clearWalFlag(file) {
	if (!fs.existsSync(file)) return;
	const wal = `${file}-wal`;
	if (fs.existsSync(wal) && fs.statSync(wal).size > 0) return;
	const fd = fs.openSync(file, 'r+');
	try {
		const head = Buffer.alloc(20);
		if (fs.readSync(fd, head, 0, 20, 0) === 20 && head[18] === 2 && head[19] === 2) {
			fs.writeSync(fd, Buffer.from([1, 1]), 0, 2, 18);
			fs.fsyncSync(fd);
		}
	} finally {
		fs.closeSync(fd);
	}
}
