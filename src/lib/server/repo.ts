import { db } from './db';
import { occurrencesInMonth } from '$lib/schedule';

import type { Bill, Category, Income, DueItem } from '$lib/types';
export type { Bill, Category, Income, DueItem };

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

export type BillInput = Omit<Bill, 'id'>;

export function createBill(b: BillInput) {
	db.prepare(
		`INSERT INTO bills (name, amount_cents, category_id, frequency, start_date, kind, autopay, notes, active)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
	).run(b.name, b.amount_cents, b.category_id, b.frequency, b.start_date, b.kind, b.autopay, b.notes, b.active);
}

export function updateBill(id: number, b: BillInput) {
	db.prepare(
		`UPDATE bills SET name = ?, amount_cents = ?, category_id = ?, frequency = ?, start_date = ?,
		 kind = ?, autopay = ?, notes = ?, active = ? WHERE id = ?`
	).run(b.name, b.amount_cents, b.category_id, b.frequency, b.start_date, b.kind, b.autopay, b.notes, b.active, id);
}

export const deleteBill = (id: number) => db.prepare('DELETE FROM bills WHERE id = ?').run(id);

// ---------- payments ----------
export function markPaid(billId: number, dueDate: string, amountCents: number) {
	db.prepare(
		`INSERT INTO payments (bill_id, due_date, amount_cents) VALUES (?, ?, ?)
		 ON CONFLICT (bill_id, due_date) DO UPDATE SET amount_cents = excluded.amount_cents`
	).run(billId, dueDate, amountCents);
}

export const markUnpaid = (billId: number, dueDate: string) =>
	db.prepare('DELETE FROM payments WHERE bill_id = ? AND due_date = ?').run(billId, dueDate);

// ---------- income ----------
export const listIncome = () =>
	plain<Income>(db.prepare('SELECT * FROM income ORDER BY active DESC, name COLLATE NOCASE').all());

export function createIncome(i: Omit<Income, 'id'>) {
	db.prepare('INSERT INTO income (name, amount_cents, frequency, start_date, active) VALUES (?, ?, ?, ?, ?)').run(
		i.name,
		i.amount_cents,
		i.frequency,
		i.start_date,
		i.active
	);
}

export function updateIncome(id: number, i: Omit<Income, 'id'>) {
	db.prepare('UPDATE income SET name = ?, amount_cents = ?, frequency = ?, start_date = ?, active = ? WHERE id = ?').run(
		i.name,
		i.amount_cents,
		i.frequency,
		i.start_date,
		i.active,
		id
	);
}

export const deleteIncome = (id: number) => db.prepare('DELETE FROM income WHERE id = ?').run(id);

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

	const incomeItems = listIncome()
		.filter((i) => i.active)
		.flatMap((i) => occurrencesInMonth(i, y, m).map((date) => ({ income: i, date })));

	const incomeTotal = incomeItems.reduce((s, i) => s + i.income.amount_cents, 0);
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
		totals: {
			income: incomeTotal,
			bills: billsTotal,
			paid: paidTotal,
			remaining: billsTotal - paidTotal,
			leftover: incomeTotal - billsTotal
		},
		byCategory: [...byCategory.values()].sort((a, b) => b.total - a.total)
	};
}
