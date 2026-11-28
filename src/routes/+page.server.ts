import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { markPaid, markUnpaid, monthOverview, getBill } from '$lib/server/repo';
import { currentMonth } from '$lib/schedule';
import { parseMoney } from '$lib/money';

export const load: PageServerLoad = ({ url }) => {
	let { y, m } = currentMonth();
	const param = url.searchParams.get('m');
	if (param && /^\d{4}-\d{2}$/.test(param)) {
		const [py, pm] = param.split('-').map(Number);
		if (pm >= 1 && pm <= 12) ({ y, m } = { y: py, m: pm });
	}
	return { y, m, ...monthOverview(y, m) };
};

export const actions: Actions = {
	pay: async ({ request }) => {
		const f = await request.formData();
		const bill = getBill(Number(f.get('bill_id')));
		const dueDate = String(f.get('due_date') ?? '');
		if (!bill || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return fail(400, { error: 'Unknown bill.' });

		const amountRaw = f.get('amount');
		const amount = amountRaw === null ? bill.amount_cents : parseMoney(String(amountRaw));
		if (amount === null) return fail(400, { error: 'Enter the amount you paid, like 82.40.' });

		markPaid(bill.id, dueDate, amount);
	},
	unpay: async ({ request }) => {
		const f = await request.formData();
		markUnpaid(Number(f.get('bill_id')), String(f.get('due_date') ?? ''));
	}
};
