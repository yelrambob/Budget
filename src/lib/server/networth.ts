import { db } from './db';
import { listAccounts, type BankAccount } from './bank';
import { listBills } from './repo';

export interface WorthItem {
	kind: 'account' | 'bill';
	/** Bank account id, or bill id as a string. */
	id: string;
	name: string;
	/** The bank's own name for it, when it has a nickname. */
	original: string;
	/** Positive = money you have; negative = money you owe. */
	value_cents: number;
	rate_bp: number | null;
	role: BankAccount['role'] | 'debt';
	note: string;
	practical: boolean;
	as_of: string | null;
	bill_id: number | null;
}

/**
 * Everything you have and owe: linked bank accounts (except ignored ones) plus cards and loans
 * whose balance you enter by hand, grouped by where the money is.
 */
export function netWorth() {
	const bills = listBills();
	const billById = new Map(bills.map((b) => [b.id, b]));
	const linkedBills = new Set<number>();
	const items: (WorthItem & { group: string })[] = [];

	for (const a of listAccounts()) {
		if (a.role === 'debt' && a.bill_id) linkedBills.add(a.bill_id);
		if (a.role === 'ignore') continue;
		const bill = a.bill_id ? billById.get(a.bill_id) : undefined;
		items.push({
			group: a.org || 'Other',
			kind: 'account',
			id: a.id,
			name: a.nickname || a.name,
			original: a.nickname ? a.name : '',
			value_cents: a.role === 'debt' ? -Math.abs(a.balance_cents) : a.balance_cents,
			rate_bp: a.rate_bp ?? bill?.apr_bp ?? null,
			role: a.role,
			note: a.note,
			practical: !!a.practical,
			as_of: a.balance_date,
			bill_id: a.bill_id
		});
	}

	for (const b of bills) {
		if (!b.active || b.balance_cents === null || linkedBills.has(b.id)) continue;
		items.push({
			group: 'Entered by hand',
			kind: 'bill',
			id: String(b.id),
			name: b.name,
			original: '',
			value_cents: -b.balance_cents,
			rate_bp: b.apr_bp,
			role: 'debt',
			note: b.notes,
			practical: !!b.practical,
			as_of: b.balance_updated,
			bill_id: b.id
		});
	}

	const sum = (xs: WorthItem[]) => xs.reduce((s, x) => s + x.value_cents, 0);
	const groups = new Map<string, WorthItem[]>();
	for (const { group, ...item } of items) groups.set(group, [...(groups.get(group) ?? []), item]);

	const practical = items.filter((i) => i.practical);
	const assets = items.filter((i) => i.role !== 'debt');
	const debts = items.filter((i) => i.role === 'debt');
	return {
		/** Checking, savings and other accounts that aren't cards or loans. */
		assets: sum(assets),
		/** Only the accounts you ticked. */
		selectedAssets: sum(assets.filter((i) => i.practical)),
		/** Everything owed on cards and loans (a positive number). */
		debt: -sum(debts),
		selectedDebt: -sum(debts.filter((i) => i.practical)),
		count: items.length,
		total: sum(items),
		have: sum(items.filter((i) => i.value_cents > 0)),
		owe: -sum(items.filter((i) => i.value_cents < 0)),
		practical: sum(practical),
		practicalHave: sum(practical.filter((i) => i.value_cents > 0)),
		practicalOwe: -sum(practical.filter((i) => i.value_cents < 0)),
		groups: [...groups.entries()]
			.map(([name, list]) => ({ name, items: list, total: sum(list) }))
			.sort((a, b) => (a.name === 'Entered by hand' ? 1 : b.name === 'Entered by hand' ? -1 : a.name.localeCompare(b.name)))
	};
}

export const setBillPractical = (billId: number, practical: boolean) =>
	db.prepare('UPDATE bills SET practical = ? WHERE id = ?').run(practical ? 1 : 0, billId);
