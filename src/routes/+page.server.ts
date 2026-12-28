import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	addExtraReceipt,
	deleteExtraReceipt,
	getBill,
	getIncome,
	listIncome,
	markNotReceived,
	markPaid,
	markReceived,
	markUnpaid,
	monthOverview
} from '$lib/server/repo';
import { isDate } from '$lib/server/forms';
import { reviewCount } from '$lib/server/bank';
import { netWorth } from '$lib/server/networth';
import { currentMonth, todayISO } from '$lib/schedule';
import { parseMoney } from '$lib/money';

export const load: PageServerLoad = ({ url }) => {
	let { y, m } = currentMonth();
	const param = url.searchParams.get('m');
	if (param && /^\d{4}-\d{2}$/.test(param)) {
		const [py, pm] = param.split('-').map(Number);
		if (pm >= 1 && pm <= 12) ({ y, m } = { y: py, m: pm });
	}
	const sources = listIncome()
		.filter((i) => i.active)
		.map((i) => ({ id: i.id, name: i.name }));
		const w = netWorth();
	const money = w.count ? { assets: w.assets, selected: w.selectedAssets, debt: w.debt, total: w.total } : null;
	return { y, m, sources, money, toReview: reviewCount(), ...monthOverview(y, m) };
};

export const actions: Actions = {
	pay: async ({ request }) => {
		const f = await request.formData();
		const bill = getBill(Number(f.get('bill_id')));
		const dueDate = String(f.get('due_date') ?? '');
		if (!bill || !isDate(dueDate)) return fail(400, { error: 'Unknown bill.' });

		const amountRaw = f.get('amount');
		const amount = amountRaw === null ? bill.amount_cents : parseMoney(String(amountRaw));
		if (amount === null) return fail(400, { error: 'Enter the amount you paid, like 82.40.' });

		markPaid(bill.id, dueDate, amount);
	},
	unpay: async ({ request }) => {
		const f = await request.formData();
		markUnpaid(Number(f.get('bill_id')), String(f.get('due_date') ?? ''));
	},
	receive: async ({ request }) => {
		const f = await request.formData();
		const income = getIncome(Number(f.get('income_id')));
		const expected = String(f.get('date') ?? '');
		if (!income || !isDate(expected)) return fail(400, { incomeError: 'Unknown income.' });

		const amountRaw = f.get('amount');
		const amount = amountRaw === null ? income.amount_cents : parseMoney(String(amountRaw));
		if (amount === null) return fail(400, { incomeError: 'Enter the amount you got, like 1450.00.' });

		// Record it as received today, unless it's for a future date (then on that date).
		const today = todayISO();
		markReceived(income.id, expected, expected > today ? expected : today, amount);
	},
	unreceive: async ({ request }) => {
		const f = await request.formData();
		markNotReceived(Number(f.get('income_id')), String(f.get('date') ?? ''));
	},
	addExtra: async ({ request }) => {
		const f = await request.formData();
		const amount = parseMoney(String(f.get('amount') ?? ''));
		const date = String(f.get('date') ?? '');
		const incomeId = Number(f.get('income_id')) || null;
		const note = String(f.get('note') ?? '').trim();
		if (amount === null || amount === 0) return fail(400, { extraError: 'Enter the amount you got, like 250.00.' });
		if (!isDate(date)) return fail(400, { extraError: 'Pick the date you got it.' });
		if (!incomeId && !note) return fail(400, { extraError: 'Pick where it came from, or describe it.' });
		addExtraReceipt(incomeId, date, amount, note);
		return { extraSaved: true };
	},
	deleteExtra: async ({ request }) => {
		const f = await request.formData();
		deleteExtraReceipt(Number(f.get('id')));
	}
};
