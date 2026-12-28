import { db, transaction } from './db';
import { occurrencesInMonth, todayISO } from '$lib/schedule';

import type { Bill, Category, Income, DueItem, Receipt, ExpectedIncome, ExtraReceipt } from '$lib/types';
export type { Bill, Category, Income, DueItem, Receipt, ExpectedIncome, ExtraReceipt };

// node:sqlite returns rows with a null prototype; spread them into plain objects so
// SvelteKit can serialize them to the browser.
const plain = <T>(rows: unknown[]) => rows.map((r) => ({ ...(r as object) })) as T[];
const one = <T>(row: unknown) => (row ? ({ ...(row as object) } as T) : undefined);

// ---------- categories ----------
export const listCategories = () =>
	plain<Category>(db.prepare('SELECT * FROM categories ORDER BY sort, name').all());

export function createCategory(name: string, icon: string, color: string) {
	const max = db.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS n FROM categories').get() as {
		n: number;
	};
	db.prepare('INSERT INTO categories (name, icon, color, sort) VALUES (?, ?, ?, ?)').run(
		name,
		icon,
		color,
		max.n
	);
}

export const updateCategory = (id: number, name: string, icon: string, color: string) =>
	db.prepare('UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?').run(name, icon, color, id);

export const deleteCategory = (id: number) => db.prepare('DELETE FROM categories WHERE id = ?').run(id);

// ---------- bills ----------
export const listBills = () =>
	plain<Bill>(db.prepare('SELECT * FROM bills ORDER BY active DESC, name COLLATE NOCASE').all());

export const getBill = (id: number) => one<Bill>(db.prepare('SELECT * FROM bills WHERE id = ?').get(id));

export type BillInput = Omit<Bill, 'id' | 'balance_updated' | 'practical'>;

export function createBill(b: BillInput) {
	db.prepare(
		`INSERT INTO bills (name, amount_cents, category_id, frequency, start_date, kind, autopay, notes, active,
		 balance_cents, apr_bp, balance_updated)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
	).run(
		b.name, b.amount_cents, b.category_id, b.frequency, b.start_date, b.kind, b.autopay, b.notes, b.active,
		b.balance_cents, b.apr_bp, b.balance_cents === null ? null : todayISO()
	);
}

export function updateBill(id: number, b: BillInput) {
	const before = getBill(id);
	db.prepare(
		`UPDATE bills SET name = ?, amount_cents = ?, category_id = ?, frequency = ?, start_date = ?,
		 kind = ?, autopay = ?, notes = ?, active = ?, apr_bp = ? WHERE id = ?`
	).run(b.name, b.amount_cents, b.category_id, b.frequency, b.start_date, b.kind, b.autopay, b.notes, b.active, b.apr_bp, id);
	if (before?.balance_cents !== b.balance_cents) setBalance(id, b.balance_cents);
}

/**
 * Enter the balance by hand (e.g. from a statement). It replaces whatever the app had worked out,
 * so earlier payments are no longer "in" it: un-marking one of them won't add it back.
 */
export function setBalance(id: number, balanceCents: number | null, asOf = todayISO()) {
	db.prepare('UPDATE bills SET balance_cents = ?, balance_updated = ? WHERE id = ?').run(
		balanceCents,
		balanceCents === null ? null : asOf,
		id
	);
	db.prepare('UPDATE payments SET balance_applied = 0 WHERE bill_id = ?').run(id);
}

/** Active bills that track a balance (credit cards, loans), biggest first. */
/** Ids of bills whose balance comes from a linked bank account. */
export const bankLinkedBillIds = () =>
	(db.prepare("SELECT bill_id FROM bank_accounts WHERE role = 'debt' AND bill_id IS NOT NULL").all() as { bill_id: number }[]).map(
		(r) => r.bill_id
	);

export const listDebts = () =>
	plain<Bill>(
		db.prepare('SELECT * FROM bills WHERE active = 1 AND balance_cents IS NOT NULL ORDER BY balance_cents DESC').all()
	);

export const deleteBill = (id: number) => db.prepare('DELETE FROM bills WHERE id = ?').run(id);

// ---------- payments ----------
const getPayment = (billId: number, dueDate: string) =>
	one<{ amount_cents: number; balance_applied: number }>(
		db.prepare('SELECT * FROM payments WHERE bill_id = ? AND due_date = ?').get(billId, dueDate)
	);

/** Record a payment. For a bill with a balance, the payment comes off the balance. */
export function markPaid(billId: number, dueDate: string, amountCents: number) {
	transaction(() => {
		const bill = getBill(billId);
		const previous = getPayment(billId, dueDate)?.balance_applied ?? 0;
		let applied = 0;
		// A card linked to the bank gets its balance from there, which already includes the payment.
		const bankLinked = !!db.prepare("SELECT 1 FROM bank_accounts WHERE bill_id = ? AND role = 'debt'").get(billId);
		if (bill && bill.balance_cents !== null && !bankLinked) {
			// Undo what an earlier version of this payment took off, then take off the new amount (not below 0).
			const owed = bill.balance_cents + previous;
			const newBalance = Math.max(0, owed - amountCents);
			applied = owed - newBalance;
			db.prepare('UPDATE bills SET balance_cents = ? WHERE id = ?').run(newBalance, billId);
		}
		db.prepare(
			`INSERT INTO payments (bill_id, due_date, amount_cents, balance_applied) VALUES (?, ?, ?, ?)
			 ON CONFLICT (bill_id, due_date) DO UPDATE SET amount_cents = excluded.amount_cents,
			 balance_applied = excluded.balance_applied`
		).run(billId, dueDate, amountCents, applied);
	});
}

export function markUnpaid(billId: number, dueDate: string) {
	transaction(() => {
		const applied = getPayment(billId, dueDate)?.balance_applied ?? 0;
		if (applied) {
			db.prepare('UPDATE bills SET balance_cents = balance_cents + ? WHERE id = ? AND balance_cents IS NOT NULL').run(
				applied,
				billId
			);
		}
		db.prepare('DELETE FROM payments WHERE bill_id = ? AND due_date = ?').run(billId, dueDate);
	});
}

// ---------- income ----------
/** Average of the last 3 payments actually received from a source, or null. */
function lastThreeAverage(incomeId: number) {
	const r = db
		.prepare(
			`SELECT ROUND(AVG(amount_cents)) AS avg, COUNT(*) AS n FROM (
			   SELECT amount_cents FROM receipts WHERE income_id = ? ORDER BY received_date DESC, id DESC LIMIT 3)`
		)
		.get(incomeId) as { avg: number | null; n: number };
	return r.n ? r.avg : null;
}

const withEstimate = (i: Income): Income => ({
	...i,
	estimate_cents: (i.kind === 'variable' && i.auto_estimate && lastThreeAverage(i.id)) || i.amount_cents
});

export const listIncome = () =>
	plain<Income>(db.prepare('SELECT * FROM income ORDER BY active DESC, name COLLATE NOCASE').all()).map(withEstimate);

export const getIncome = (id: number) => {
	const i = one<Income>(db.prepare('SELECT * FROM income WHERE id = ?').get(id));
	return i ? withEstimate(i) : undefined;
};

export function createIncome(i: Omit<Income, 'id'>) {
	db.prepare(
		'INSERT INTO income (name, amount_cents, frequency, start_date, kind, notes, auto_estimate, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
	).run(i.name, i.amount_cents, i.frequency, i.start_date, i.kind, i.notes, i.auto_estimate, i.active);
}

export function updateIncome(id: number, i: Omit<Income, 'id'>) {
	db.prepare(
		'UPDATE income SET name = ?, amount_cents = ?, frequency = ?, start_date = ?, kind = ?, notes = ?, auto_estimate = ?, active = ? WHERE id = ?'
	).run(i.name, i.amount_cents, i.frequency, i.start_date, i.kind, i.notes, i.auto_estimate, i.active, id);
}

export const deleteIncome = (id: number) => db.prepare('DELETE FROM income WHERE id = ?').run(id);

/**
 * Average of what actually came in per payment, over each source's last 6 receipts.
 * For variable income this is a better guide than the estimate.
 */
export function recentAverages() {
	const rows = plain<{ income_id: number; avg: number; n: number }>(
		db
			.prepare(
				`SELECT income_id, ROUND(AVG(amount_cents)) AS avg, COUNT(*) AS n FROM (
				   SELECT income_id, amount_cents,
				          ROW_NUMBER() OVER (PARTITION BY income_id ORDER BY received_date DESC, id DESC) AS rn
				   FROM receipts WHERE income_id IS NOT NULL
				 ) WHERE rn <= 6 GROUP BY income_id`
			)
			.all()
	);
	return Object.fromEntries(rows.map((r) => [r.income_id, { avg_cents: r.avg, count: r.n }])) as Record<
		number,
		{ avg_cents: number; count: number }
	>;
}

/** Total actually received in each of the last `n` full months before (y, m), oldest first. */
export function receivedByMonth(y: number, m: number, n: number) {
	const out: { month: string; total: number }[] = [];
	for (let k = n; k >= 1; k--) {
		const d = new Date(y, m - 1 - k, 1);
		const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
		const row = db
			.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS t FROM receipts WHERE received_date LIKE ?')
			.get(`${month}-%`) as { t: number };
		out.push({ month, total: row.t });
	}
	return out;
}

// ---------- money received ----------
/** Mark a scheduled income date as received, with what actually came in. */
export function markReceived(incomeId: number, expectedDate: string, receivedDate: string, amountCents: number) {
	db.prepare(
		`INSERT INTO receipts (income_id, expected_date, received_date, amount_cents) VALUES (?, ?, ?, ?)
		 ON CONFLICT (income_id, expected_date) WHERE expected_date IS NOT NULL
		 DO UPDATE SET amount_cents = excluded.amount_cents, received_date = excluded.received_date`
	).run(incomeId, expectedDate, receivedDate, amountCents);
}

export const markNotReceived = (incomeId: number, expectedDate: string) =>
	db.prepare('DELETE FROM receipts WHERE income_id = ? AND expected_date = ?').run(incomeId, expectedDate);

/** Money that came in off-schedule: a bonus, a side job, a late or partial payment. */
export function addExtraReceipt(incomeId: number | null, receivedDate: string, amountCents: number, note: string) {
	const r = db
		.prepare('INSERT INTO receipts (income_id, expected_date, received_date, amount_cents, note) VALUES (?, NULL, ?, ?, ?)')
		.run(incomeId, receivedDate, amountCents, note);
	return Number(r.lastInsertRowid);
}

export const deleteExtraReceipt = (id: number) =>
	db.prepare('DELETE FROM receipts WHERE id = ? AND expected_date IS NULL').run(id);

// ---------- month view ----------
export function monthOverview(y: number, m: number) {
	const categories = listCategories();
	const catById = new Map(categories.map((c) => [c.id, c]));
	const bills = listBills().filter((b) => b.active);

	const prefix = `${y}-${String(m).padStart(2, '0')}`;
	const payments = plain<{ bill_id: number; due_date: string; amount_cents: number; paid_at: string }>(
		db.prepare('SELECT * FROM payments WHERE due_date LIKE ?').all(`${prefix}-%`)
	);
	const paidMap = new Map(payments.map((p) => [`${p.bill_id}|${p.due_date}`, p]));

	const due: DueItem[] = [];
	for (const bill of bills) {
		for (const due_date of occurrencesInMonth(bill, y, m)) {
			const p = paidMap.get(`${bill.id}|${due_date}`);
			due.push({
				bill,
				category: bill.category_id ? (catById.get(bill.category_id) ?? null) : null,
				due_date,
				paid: p ? { amount_cents: p.amount_cents, paid_at: p.paid_at } : null
			});
		}
	}
	due.sort((a, b) => a.due_date.localeCompare(b.due_date) || a.bill.name.localeCompare(b.bill.name));

	// Income: each scheduled date, and whether (and how much) it came in.
	const receivedForMonth = plain<Receipt>(
		db.prepare('SELECT * FROM receipts WHERE expected_date LIKE ?').all(`${prefix}-%`)
	);
	const receivedMap = new Map(receivedForMonth.map((r) => [`${r.income_id}|${r.expected_date}`, r]));
	const incomeItems: ExpectedIncome[] = listIncome()
		.filter((i) => i.active)
		.flatMap((i) =>
			occurrencesInMonth(i, y, m).map((date) => ({ income: i, date, received: receivedMap.get(`${i.id}|${date}`) ?? null }))
		)
		.sort((a, b) => a.date.localeCompare(b.date) || a.income.name.localeCompare(b.income.name));

	const extras = plain<ExtraReceipt>(
		db
			.prepare(
				`SELECT r.*, i.name AS income_name FROM receipts r LEFT JOIN income i ON i.id = r.income_id
				 WHERE r.expected_date IS NULL AND r.received_date LIKE ? ORDER BY r.received_date, r.id`
			)
			.all(`${prefix}-%`)
	);

	const extrasTotal = extras.reduce((s, r) => s + r.amount_cents, 0);
	const scheduledReceived = incomeItems.reduce((s, i) => s + (i.received?.amount_cents ?? 0), 0);
	const pendingIncome = incomeItems.reduce((s, i) => s + (i.received ? 0 : (i.income.estimate_cents ?? i.income.amount_cents)), 0);
	const receivedTotal = scheduledReceived + extrasTotal;
	// Expected income: what came in, plus the estimate for dates that haven't come in yet.
	const incomeTotal = receivedTotal + pendingIncome;

	// A paid bill counts at what was actually paid; an unpaid one at its expected amount.
	const billsTotal = due.reduce((s, d) => s + (d.paid?.amount_cents ?? d.bill.amount_cents), 0);
	const paidTotal = due.reduce((s, d) => s + (d.paid?.amount_cents ?? 0), 0);

	const byCategory = new Map<string, { category: Category | null; total: number }>();
	for (const d of due) {
		const key = String(d.category?.id ?? 'none');
		const entry = byCategory.get(key) ?? { category: d.category, total: 0 };
		entry.total += d.paid?.amount_cents ?? d.bill.amount_cents;
		byCategory.set(key, entry);
	}

	return {
		due,
		incomeItems,
		extras,
		totals: {
			income: incomeTotal,
			received: receivedTotal,
			pendingIncome,
			// What's left if nothing else comes in: received so far minus all of this month's bills.
			leftoverReceived: receivedTotal - billsTotal,
			bills: billsTotal,
			paid: paidTotal,
			remaining: billsTotal - paidTotal,
			leftover: incomeTotal - billsTotal
		},
		byCategory: [...byCategory.values()].sort((a, b) => b.total - a.total)
	};
}
