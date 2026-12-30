import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const dataDir = process.env.DATA_DIR ?? 'data';
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(join(dataDir, 'budget.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

let depth = 0;
/** Run fn in a transaction; nested calls become savepoints, so helpers can call each other. */
export function transaction<T>(fn: () => T): T {
	const sp = `sp${depth}`;
	db.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${sp}`);
	depth++;
	try {
		const result = fn();
		depth--;
		db.exec(depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
		return result;
	} catch (e) {
		depth--;
		db.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
		throw e;
	}
}

db.exec(`
CREATE TABLE IF NOT EXISTS categories (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL UNIQUE,
	icon TEXT NOT NULL DEFAULT '📦',
	color TEXT NOT NULL DEFAULT '#64748b',
	sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bills (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	amount_cents INTEGER NOT NULL,
	category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
	frequency TEXT NOT NULL DEFAULT 'monthly',
	start_date TEXT NOT NULL,
	kind TEXT NOT NULL DEFAULT 'fixed',
	autopay INTEGER NOT NULL DEFAULT 0,
	notes TEXT NOT NULL DEFAULT '',
	active INTEGER NOT NULL DEFAULT 1,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
	id INTEGER PRIMARY KEY,
	bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
	due_date TEXT NOT NULL,
	amount_cents INTEGER NOT NULL,
	paid_at TEXT NOT NULL DEFAULT (datetime('now')),
	UNIQUE (bill_id, due_date)
);

CREATE TABLE IF NOT EXISTS income (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	amount_cents INTEGER NOT NULL,
	frequency TEXT NOT NULL DEFAULT 'monthly',
	start_date TEXT NOT NULL,
	kind TEXT NOT NULL DEFAULT 'fixed',
	active INTEGER NOT NULL DEFAULT 1
);

-- Money that actually came in. expected_date links it to a scheduled income date
-- (marking that paycheck/payment as received); without one it's an extra, unscheduled deposit.
CREATE TABLE IF NOT EXISTS receipts (
	id INTEGER PRIMARY KEY,
	income_id INTEGER REFERENCES income(id) ON DELETE SET NULL,
	expected_date TEXT,
	received_date TEXT NOT NULL,
	amount_cents INTEGER NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS receipts_expected ON receipts (income_id, expected_date)
	WHERE expected_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS receipts_date ON receipts (received_date);
`);

// Bank linking (SimpleFIN). settings holds the access URL and last sync time.
db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS bank_accounts (
	id TEXT PRIMARY KEY,
	org TEXT NOT NULL DEFAULT '',
	name TEXT NOT NULL,
	balance_cents INTEGER NOT NULL DEFAULT 0,
	balance_date TEXT,
	-- cash: checking/savings, watched for bills and income. debt: a card or loan, linked to a bill
	-- whose balance it keeps up to date. ignore: skipped.
	role TEXT NOT NULL DEFAULT 'cash',
	bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS bank_transactions (
	account_id TEXT NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
	id TEXT NOT NULL,
	posted TEXT NOT NULL,
	amount_cents INTEGER NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	-- new: waiting for review (suggested = the app has a guess). matched: applied to a bill or income.
	-- ignored: not a bill or income. other: no guess, tucked away under "other activity".
	status TEXT NOT NULL DEFAULT 'new',
	suggestion TEXT,
	bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL,
	income_id INTEGER REFERENCES income(id) ON DELETE SET NULL,
	due_date TEXT,
	receipt_id INTEGER,
	note TEXT NOT NULL DEFAULT '',
	PRIMARY KEY (account_id, id)
);
CREATE INDEX IF NOT EXISTS bank_tx_status ON bank_transactions (status, posted);

-- "Always treat transactions like this one as ...", keyed on the description with numbers stripped.
CREATE TABLE IF NOT EXISTS match_rules (
	pattern TEXT PRIMARY KEY,
	target TEXT NOT NULL
);
`);

// Databases made by older versions: add columns that came later.
const hasColumn = (table: string, col: string) =>
	(db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);
if (!hasColumn('income', 'kind')) db.exec("ALTER TABLE income ADD COLUMN kind TEXT NOT NULL DEFAULT 'fixed'");
// Debts: what's owed (null = not tracked), APR in hundredths of a percent, and when the balance was last entered.
if (!hasColumn('bills', 'balance_cents')) db.exec('ALTER TABLE bills ADD COLUMN balance_cents INTEGER');
if (!hasColumn('bills', 'apr_bp')) db.exec('ALTER TABLE bills ADD COLUMN apr_bp INTEGER');
if (!hasColumn('bills', 'balance_updated')) db.exec('ALTER TABLE bills ADD COLUMN balance_updated TEXT');
// How much of each payment was taken off the bill's balance, so un-marking it can put it back.
// Your own name for a linked bank account; empty = use the bank's name.
if (!hasColumn('bank_accounts', 'nickname')) db.exec("ALTER TABLE bank_accounts ADD COLUMN nickname TEXT NOT NULL DEFAULT ''");
// Notes everywhere, interest rates on accounts, and which accounts count toward "practical" net worth.
const addColumn = (table: string, col: string, def: string) => {
	if (!hasColumn(table, col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
};
addColumn('bank_accounts', 'note', "TEXT NOT NULL DEFAULT ''");
addColumn('bank_accounts', 'rate_bp', 'INTEGER'); // APR on cards/loans, APY on savings; hundredths of a percent
addColumn('bank_accounts', 'practical', 'INTEGER NOT NULL DEFAULT 1');
addColumn('bills', 'practical', 'INTEGER NOT NULL DEFAULT 1');
addColumn('income', 'notes', "TEXT NOT NULL DEFAULT ''");
addColumn('income', 'auto_estimate', 'INTEGER NOT NULL DEFAULT 0'); // estimate = average of the last 3 paychecks
addColumn('bank_transactions', 'memo', "TEXT NOT NULL DEFAULT ''"); // your note on a transaction
if (!hasColumn('payments', 'balance_applied')) db.exec('ALTER TABLE payments ADD COLUMN balance_applied INTEGER NOT NULL DEFAULT 0');

const DEFAULT_CATEGORIES: [string, string, string][] = [
	['Housing', '🏠', '#0f766e'],
	['Utilities & Bills', '💡', '#ca8a04'],
	['Credit Cards & Debt', '💳', '#dc2626'],
	['Subscriptions & Streaming', '📺', '#7c3aed'],
	['Transportation', '🚗', '#2563eb'],
	['Food', '🛒', '#16a34a'],
	['Health', '🩺', '#db2777'],
	['Insurance', '🛡️', '#0891b2'],
	['Family & Personal', '👨‍👩‍👧', '#ea580c'],
	['Lifestyle & Entertainment', '🎉', '#9333ea'],
	['Savings & Goals', '💰', '#059669'],
	['Miscellaneous', '📦', '#64748b']
];

const count = db.prepare('SELECT COUNT(*) AS n FROM categories').get() as { n: number };
if (count.n === 0) {
	const insert = db.prepare('INSERT INTO categories (name, icon, color, sort) VALUES (?, ?, ?, ?)');
	DEFAULT_CATEGORIES.forEach(([name, icon, color], i) => insert.run(name, icon, color, i));
}
