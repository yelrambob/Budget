import { db, transaction } from './db';
import { claim, fetchAccounts, type SfAccount } from './simplefin';
import {
	addExtraReceipt,
	deleteExtraReceipt,
	getBill,
	getIncome,
	listBills,
	listIncome,
	markNotReceived,
	markPaid,
	markReceived,
	markUnpaid,
	setBalance
} from './repo';
import { occurrencesInMonth, toISO } from '$lib/schedule';
import { parseMoney } from '$lib/money';
import type { Bill, Income } from '$lib/types';

const plain = <T>(rows: unknown[]) => rows.map((r) => ({ ...(r as object) })) as T[];

export interface BankAccount {
	id: string;
	org: string;
	name: string;
	/** Your own name for the account; '' = use the bank's name. */
	nickname: string;
	balance_cents: number;
	balance_date: string | null;
	role: 'cash' | 'debt' | 'ignore';
	bill_id: number | null;
	note: string;
	/** APR (cards, loans) or APY (savings), in hundredths of a percent. */
	rate_bp: number | null;
	/** 1 = counts toward practical net worth. */
	practical: number;
}

export interface MatchRule {
	pattern: string;
	target: string;
}

export interface BankTx {
	account_id: string;
	id: string;
	posted: string;
	amount_cents: number;
	description: string;
	status: 'new' | 'matched' | 'ignored' | 'other';
	suggestion: string | null;
	bill_id: number | null;
	income_id: number | null;
	due_date: string | null;
	receipt_id: number | null;
	note: string;
	/** Your own note. */
	memo: string;
	account_name?: string;
}

// ---------- settings ----------
const getSetting = (key: string) =>
	(db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
const setSetting = (key: string, value: string | null) =>
	value === null
		? db.prepare('DELETE FROM settings WHERE key = ?').run(key)
		: db
				.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
				.run(key, value);

export function bankStatus() {
	return {
		linked: getSetting('simplefin_access') !== null,
		lastSync: getSetting('last_sync'),
		lastError: getSetting('last_sync_error'),
		warnings: JSON.parse(getSetting('last_sync_warnings') ?? '[]') as string[]
	};
}

export async function link(setupToken: string) {
	const access = await claim(setupToken);
	setSetting('simplefin_access', access);
	setSetting('last_sync', null);
	return sync();
}

/** Forget the SimpleFIN link and downloaded accounts. Bills, income and payments stay as they are. */
export function unlink() {
	for (const k of ['simplefin_access', 'last_sync', 'last_sync_error', 'last_sync_warnings']) setSetting(k, null);
	db.exec('DELETE FROM bank_transactions; DELETE FROM bank_accounts;');
}

// ---------- matching helpers ----------
/** Description with numbers and punctuation stripped, so "AUTOPAY 12/05 ID 4471" and "AUTOPAY 01/05 ID 9921" match. */
export const pattern = (description: string) =>
	description
		.toLowerCase()
		.replace(/[^a-z]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** Bank codes that follow the useful part of a description ("... PAYROLL PPD ID 1620047000"). */
const TAIL = new Set(['ppd', 'ccd', 'web', 'id', 'des', 'indn', 'trn', 'ach', 'pos', 'tel', 'co', 'entry', 'descr', 'orig']);

/** Suggested text for a rule: the description up to the first bank code. "AHS Hospital Cor PAYROLL PPD ID: 162…" -> "ahs hospital cor payroll". */
export function rulePattern(description: string) {
	const ws = pattern(description)
		.split(' ')
		.filter((w) => w.length > 1);
	const cut = ws.findIndex((w, i) => i >= 1 && TAIL.has(w));
	return (cut === -1 ? ws : ws.slice(0, cut)).join(' ');
}

/** The rule for a description: the longest rule text it contains (whole words). */
function findRule(description: string): MatchRule | undefined {
	const d = ` ${pattern(description)} `;
	return plain<MatchRule>(db.prepare('SELECT * FROM match_rules ORDER BY LENGTH(pattern) DESC').all()).find(
		(r) => r.pattern && d.includes(` ${r.pattern} `)
	);
}

export const listRules = () => plain<MatchRule>(db.prepare('SELECT * FROM match_rules ORDER BY pattern').all());
export const deleteRule = (p: string) => db.prepare('DELETE FROM match_rules WHERE pattern = ?').run(p);

/** Change a rule's text or what it does. */
export function updateRule(oldPattern: string, newText: string, target: string) {
	const p = pattern(newText);
	if (!p) return;
	transaction(() => {
		deleteRule(oldPattern);
		db.prepare('INSERT INTO match_rules (pattern, target) VALUES (?, ?) ON CONFLICT (pattern) DO UPDATE SET target = excluded.target').run(p, target);
	});
}

const GENERIC = new Set([
	'the', 'and', 'for', 'card', 'credit', 'bill', 'payment', 'pay', 'loan', 'insurance', 'monthly', 'premium',
	'service', 'services', 'inc', 'llc', 'com', 'www', 'bank', 'online', 'transfer', 'deposit', 'gas', 'phone', 'plan'
]);
const words = (s: string) =>
	pattern(s)
		.split(' ')
		.filter((w) => w.length >= 3 && !GENERIC.has(w));

function nameHit(name: string, description: string, extra: string[] = []) {
	const desc = pattern(description);
	const descWords = new Set(desc.split(' '));
	const squashed = desc.replace(/ /g, '');
	const nameSquashed = pattern(name).replace(/ /g, '');
	if (nameSquashed.length >= 4 && squashed.includes(nameSquashed)) return true;
	return [...words(name), ...extra.flatMap(words)].some((w) => descWords.has(w));
}

const dayDiff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** Scheduled dates of an item in the months around a date. */
function nearbyDates(item: { frequency: string; start_date: string }, iso: string) {
	const [y, m] = iso.split('-').map(Number);
	const out: string[] = [];
	for (const k of [-1, 0, 1]) {
		const d = new Date(y, m - 1 + k, 1);
		out.push(...occurrencesInMonth(item, d.getFullYear(), d.getMonth() + 1));
	}
	return out;
}

/** The nearest due date of this bill, within `days` of the transaction, that isn't marked paid yet. */
function openBillDate(bill: Bill, posted: string, days: number) {
	const paid = db.prepare('SELECT 1 FROM payments WHERE bill_id = ? AND due_date = ?');
	return (
		nearbyDates(bill, posted)
			.filter((d) => dayDiff(d, posted) <= days && !paid.get(bill.id, d))
			.sort((a, b) => dayDiff(a, posted) - dayDiff(b, posted))[0] ?? null
	);
}

function openIncomeDate(income: Income, posted: string, days: number) {
	const got = db.prepare('SELECT 1 FROM receipts WHERE income_id = ? AND expected_date = ?');
	return (
		nearbyDates(income, posted)
			.filter((d) => dayDiff(d, posted) <= days && !got.get(income.id, d))
			.sort((a, b) => dayDiff(a, posted) - dayDiff(b, posted))[0] ?? null
	);
}

/** The app's best guess at what a transaction is ("bill:3", "income:2"), or null. */
function suggest(tx: { posted: string; amount_cents: number; description: string }, account: BankAccount) {
	const amount = Math.abs(tx.amount_cents);
	if (tx.amount_cents < 0) {
		// Money out: a bill. Words from a linked card's bank name count too ("CHASE CARD AUTOPAY" -> your Chase Visa).
		const linkedOrgs = new Map<number, string[]>();
		for (const a of listAccounts()) if (a.bill_id) linkedOrgs.set(a.bill_id, [a.org, a.name, a.nickname]);
		let best: { score: number; id: number } | null = null;
		for (const bill of listBills().filter((b) => b.active)) {
			if (account.role === 'debt' && account.bill_id === bill.id) continue; // a card can't pay itself
			const open = openBillDate(bill, tx.posted, 12);
			if (!open) continue;
			let score = 0;
			if (nameHit(bill.name, tx.description, linkedOrgs.get(bill.id) ?? [])) score += 2;
			if (bill.amount_cents === amount && dayDiff(open, tx.posted) <= 5) score += 1;
			if (score && (!best || score > best.score)) best = { score, id: bill.id };
		}
		return best ? `bill:${best.id}` : null;
	}
	if (account.role !== 'cash') return null;
	// Money in: income.
	let best: { score: number; id: number } | null = null;
	for (const inc of listIncome().filter((i) => i.active)) {
		let score = 0;
		if (nameHit(inc.name, tx.description)) score += 2;
		const open = openIncomeDate(inc, tx.posted, 6);
		if (open) {
			const off = Math.abs(inc.amount_cents - amount) / Math.max(1, inc.amount_cents);
			if (inc.kind === 'fixed' ? off === 0 : off <= 0.25) score += 1;
		}
		if (score && (!best || score > best.score)) best = { score, id: inc.id };
	}
	return best ? `income:${best.id}` : null;
}

// ---------- applying a match ----------
const updateTx = db.prepare(
	`UPDATE bank_transactions SET status = ?, bill_id = ?, income_id = ?, due_date = ?, receipt_id = ?, note = ?
	 WHERE account_id = ? AND id = ?`
);

/** Treat a transaction as a bill payment, income, or nothing ("ignore"). */
function apply(tx: BankTx, target: string) {
	const [kind, rawId] = target.split(':');
	const id = Number(rawId);
	const amount = Math.abs(tx.amount_cents);

	if (kind === 'bill') {
		const bill = getBill(id);
		if (!bill) return;
		const due = openBillDate(bill, tx.posted, 20);
		if (due) markPaid(bill.id, due, amount);
		updateTx.run('matched', bill.id, null, due, null, due ? '' : 'Was already marked paid', tx.account_id, tx.id);
	} else if (kind === 'income') {
		const inc = getIncome(id);
		if (!inc) return;
		const expected = inc.frequency === 'irregular' ? null : openIncomeDate(inc, tx.posted, 10);
		if (expected) {
			markReceived(inc.id, expected, tx.posted, amount);
			updateTx.run('matched', null, inc.id, expected, null, '', tx.account_id, tx.id);
		} else {
			const receiptId = addExtraReceipt(inc.id, tx.posted, amount, tx.description);
			updateTx.run('matched', null, inc.id, null, receiptId, 'Logged as extra', tx.account_id, tx.id);
		}
	} else {
		updateTx.run('ignored', null, null, null, null, '', tx.account_id, tx.id);
	}
}

const getTx = (accountId: string, id: string) => {
	const row = db.prepare('SELECT * FROM bank_transactions WHERE account_id = ? AND id = ?').get(accountId, id);
	return row ? ({ ...(row as object) } as BankTx) : undefined;
};

/** Apply a choice from the review list; with `remember`, do the same for matching transactions from now on. */
export function assign(accountId: string, id: string, target: string, remember: boolean, ruleText = '') {
	const tx = getTx(accountId, id);
	if (!tx) return;
	transaction(() => {
		apply(tx, target);
		const p = pattern(ruleText) || rulePattern(tx.description);
		if (remember && p) {
			db.prepare('INSERT INTO match_rules (pattern, target) VALUES (?, ?) ON CONFLICT (pattern) DO UPDATE SET target = excluded.target').run(p, target);
			// Others like it that are still waiting.
			for (const other of plain<BankTx>(
				db.prepare("SELECT * FROM bank_transactions WHERE status IN ('new', 'other') ORDER BY posted").all()
			)) {
				if (` ${pattern(other.description)} `.includes(` ${p} `)) apply(other, target);
			}
		}
	});
}

export const setTxMemo = (accountId: string, id: string, memo: string) =>
	db.prepare('UPDATE bank_transactions SET memo = ? WHERE account_id = ? AND id = ?').run(memo.trim().slice(0, 500), accountId, id);

/** Put a transaction back up for review, reversing what it did. Also drops the rule that matched it. */
export function undo(accountId: string, id: string) {
	const tx = getTx(accountId, id);
	if (!tx) return;
	transaction(() => {
		if (tx.bill_id && tx.due_date) markUnpaid(tx.bill_id, tx.due_date);
		if (tx.income_id && tx.due_date) markNotReceived(tx.income_id, tx.due_date);
		if (tx.receipt_id) deleteExtraReceipt(tx.receipt_id);
		const rule = findRule(tx.description);
		if (rule) deleteRule(rule.pattern);
		updateTx.run('new', null, null, null, null, '', accountId, id);
	});
}

// ---------- accounts ----------
export const listAccounts = () => plain<BankAccount>(db.prepare('SELECT * FROM bank_accounts ORDER BY org, name').all());

export function setAccountRole(id: string, role: string, billId: number | null) {
	const r = role === 'debt' || role === 'ignore' ? role : 'cash';
	db.prepare('UPDATE bank_accounts SET role = ?, bill_id = ? WHERE id = ?').run(r, r === 'debt' ? billId : null, id);
	const acct = listAccounts().find((a) => a.id === id);
	if (acct && r === 'debt' && billId) setBalance(billId, owed(acct.balance_cents), acct.balance_date ?? undefined);
	resuggest();
}

/** Guess again for transactions that had no guess (e.g. after linking a card, its bank's name now points to a bill). */
function resuggest() {
	const accounts = new Map(listAccounts().map((a) => [a.id, a]));
	const set = db.prepare("UPDATE bank_transactions SET status = 'new', suggestion = ? WHERE account_id = ? AND id = ?");
	for (const tx of plain<BankTx>(db.prepare("SELECT * FROM bank_transactions WHERE status = 'other'").all())) {
		const acct = accounts.get(tx.account_id);
		if (!acct || acct.role === 'ignore') continue;
		const s = suggest(tx, acct);
		if (s) set.run(s, tx.account_id, tx.id);
	}
}

/** Give an account your own name (blank goes back to the bank's name). Syncing never changes it. */
export const setNickname = (id: string, nickname: string) =>
	db.prepare('UPDATE bank_accounts SET nickname = ? WHERE id = ?').run(nickname.trim().slice(0, 60), id);

/** Notes, interest rate and the practical-net-worth choice for an account. */
export function updateAccountDetails(id: string, d: { note: string; rate_bp: number | null; practical: boolean }) {
	db.prepare('UPDATE bank_accounts SET note = ?, rate_bp = ?, practical = ? WHERE id = ?').run(
		d.note.trim().slice(0, 1000),
		d.rate_bp,
		d.practical ? 1 : 0,
		id
	);
	// A card or loan's rate is also its bill's APR (used for payoff estimates).
	const acct = listAccounts().find((a) => a.id === id);
	if (acct?.role === 'debt' && acct.bill_id && d.rate_bp !== null) {
		db.prepare('UPDATE bills SET apr_bp = ? WHERE id = ?').run(d.rate_bp, acct.bill_id);
	}
}

/** Cards and loans are usually reported as negative balances; what you owe is the size of it. */
const owed = (balanceCents: number) => Math.abs(balanceCents);

// ---------- review lists ----------
const txWithAccount = `SELECT t.*, COALESCE(NULLIF(a.nickname, ''), a.name) AS account_name FROM bank_transactions t JOIN bank_accounts a ON a.id = t.account_id`;
export const listReview = () => plain<BankTx>(db.prepare(`${txWithAccount} WHERE t.status = 'new' ORDER BY t.posted DESC`).all());
export const listOther = () =>
	plain<BankTx>(db.prepare(`${txWithAccount} WHERE t.status = 'other' ORDER BY t.posted DESC LIMIT 200`).all());
export const listHandled = () =>
	plain<BankTx>(
		db.prepare(`${txWithAccount} WHERE t.status IN ('matched', 'ignored') ORDER BY t.posted DESC LIMIT 100`).all()
	);
export interface TxFilter {
	account?: string;
	q?: string;
	show?: 'all' | 'check' | 'bills' | 'income' | 'ignored' | 'other';
	limit?: number;
}

/** All downloaded transactions, newest first, with filters. With one account, also the balance after each. */
export function listTransactions(f: TxFilter) {
	const where: string[] = [];
	const args: (string | number)[] = [];
	if (f.account) {
		where.push('t.account_id = ?');
		args.push(f.account);
	}
	if (f.q) {
		where.push("(t.description LIKE ? OR t.memo LIKE ? OR CAST(ABS(t.amount_cents) / 100.0 AS TEXT) LIKE ?)");
		args.push(`%${f.q}%`, `%${f.q}%`, `${f.q.replace(/[$,]/g, '')}%`);
	}
	const show: Record<string, string> = {
		check: "t.status = 'new'",
		bills: "t.status = 'matched' AND t.bill_id IS NOT NULL",
		income: "t.status = 'matched' AND t.income_id IS NOT NULL",
		ignored: "t.status = 'ignored'",
		other: "t.status = 'other'"
	};
	if (f.show && show[f.show]) where.push(show[f.show]);
	const limit = Math.min(f.limit ?? 200, 5000);
	const sql = `${txWithAccount} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
		ORDER BY t.posted DESC, t.rowid DESC LIMIT ${limit + 1}`;
	const rows = plain<BankTx>(db.prepare(sql).all(...args));

	// Running balance: walk back from the account's current balance through all its transactions.
	let balances: Map<string, number> | null = null;
	const acct = f.account ? listAccounts().find((a) => a.id === f.account) : undefined;
	if (acct) {
		balances = new Map();
		let bal = acct.balance_cents;
		const all = db
			.prepare('SELECT id, amount_cents FROM bank_transactions WHERE account_id = ? ORDER BY posted DESC, rowid DESC')
			.all(acct.id) as { id: string; amount_cents: number }[];
		for (const t of all) {
			balances.set(t.id, bal);
			bal -= t.amount_cents;
		}
	}
	const total = (db.prepare(`SELECT COUNT(*) AS n FROM bank_transactions t ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`).get(...args) as { n: number }).n;
	return {
		total,
		more: rows.length > limit,
		rows: rows.slice(0, limit).map((t) => ({
			...t,
			rule_text: rulePattern(t.description),
			balance_after: balances?.get(t.id) ?? null
		}))
	};
}

export const reviewCount = () =>
	(db.prepare("SELECT COUNT(*) AS n FROM bank_transactions WHERE status = 'new'").get() as { n: number }).n;

// ---------- sync ----------
const localDate = (unix: number) => {
	const d = new Date(unix * 1000);
	return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
};

let running: Promise<{ added: number; matched: number }> | null = null;

/** Download from SimpleFIN: update accounts and linked balances, then match new transactions. */
export function sync() {
	running ??= doSync().finally(() => (running = null));
	return running;
}

async function doSync() {
	const access = getSetting('simplefin_access');
	if (!access) throw new Error('Not linked to SimpleFIN.');

	const last = getSetting('last_sync');
	const now = Date.now() / 1000;
	// First time: as far back as SimpleFIN gives (it serves up to about 90 days). After that, from a week before the last sync (banks post late).
	const start = last ? Date.parse(last) / 1000 - 7 * 86_400 : now - 90 * 86_400;

	let data;
	try {
		data = await fetchAccounts(access, start);
	} catch (e) {
		setSetting('last_sync_error', (e as Error).message);
		throw e;
	}

	let added = 0;
	let matched = 0;
	try {
		transaction(() => {
		for (const a of data.accounts) {
			const acct = upsertAccount(a);
			if (acct.role === 'ignore') continue;
			for (const t of a.transactions ?? []) {
				if (t.pending) continue;
				const amount = parseMoney(String(t.amount).replace('-', ''));
				if (amount === null) continue;
				const tx = {
					account_id: acct.id,
					id: String(t.id),
					posted: localDate(t.posted),
					amount_cents: String(t.amount).trim().startsWith('-') ? -amount : amount,
					description: [t.description, t.payee && t.payee !== t.description ? t.payee : '']
						.filter(Boolean)
						.join(' · ')
				};
				const ins = db
					.prepare(
						`INSERT INTO bank_transactions (account_id, id, posted, amount_cents, description, status)
						 VALUES (?, ?, ?, ?, ?, 'new') ON CONFLICT DO NOTHING`
					)
					.run(tx.account_id, tx.id, tx.posted, tx.amount_cents, tx.description);
				if (!ins.changes) continue;
				added++;
				if (handleNew(getTx(tx.account_id, tx.id)!, acct)) matched++;
			}
		}
		// Balances last, so they reflect the bank rather than the payments just matched.
		for (const acct of listAccounts()) {
			if (acct.role === 'debt' && acct.bill_id && getBill(acct.bill_id)) {
				setBalance(acct.bill_id, owed(acct.balance_cents), acct.balance_date ?? undefined);
			}
		}
		setSetting('last_sync', new Date(now * 1000).toISOString());
		setSetting('last_sync_error', null);
		setSetting('last_sync_warnings', JSON.stringify(data.errors));
		});
	} catch (e) {
		setSetting('last_sync_error', `Sync failed: ${(e as Error).message}`);
		throw e;
	}
	return { added, matched };
}

function upsertAccount(a: SfAccount): BankAccount {
	const balance = parseMoney(String(a.balance).replace('-', '')) ?? 0;
	const cents = String(a.balance).trim().startsWith('-') ? -balance : balance;
	const date = a['balance-date'] ? localDate(a['balance-date']) : null;
	const org = a.org?.name ?? a.org?.domain ?? '';
	db.prepare(
		`INSERT INTO bank_accounts (id, org, name, balance_cents, balance_date, role) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT (id) DO UPDATE SET org = excluded.org, name = excluded.name,
		 balance_cents = excluded.balance_cents, balance_date = excluded.balance_date`
	).run(String(a.id), org, a.name, cents, date, cents < 0 ? 'debt' : 'cash');
	return listAccounts().find((x) => x.id === String(a.id))!;
}

/** Handle a newly downloaded transaction. Returns true if it was matched automatically. */
function handleNew(tx: BankTx, account: BankAccount): boolean {
	// A payment or refund showing on the card itself: the matching withdrawal from checking is what counts.
	if (account.role === 'debt' && tx.amount_cents > 0) {
		updateTx.run('ignored', null, null, null, null, 'Payment or refund on this card', tx.account_id, tx.id);
		return false;
	}
	const rule = findRule(tx.description);
	if (rule) {
		apply(tx, rule.target);
		return rule.target !== 'ignore';
	}
	const s = suggest(tx, account);
	db.prepare('UPDATE bank_transactions SET status = ?, suggestion = ? WHERE account_id = ? AND id = ?').run(
		s ? 'new' : 'other',
		s,
		tx.account_id,
		tx.id
	);
	return false;
}

/** Sync in the background every few hours while the app is running. */
export function startAutoSync() {
	const SIX_HOURS = 6 * 3600 * 1000;
	const tick = () => {
		const s = bankStatus();
		if (!s.linked) return;
		if (s.lastSync && Date.now() - Date.parse(s.lastSync) < SIX_HOURS) return;
		sync().catch(() => {});
	};
	setTimeout(tick, 15_000);
	setInterval(tick, 3600 * 1000).unref();
}
