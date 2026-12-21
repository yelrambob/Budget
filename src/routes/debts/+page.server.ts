import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bankLinkedBillIds, getBill, listDebts, setBalance } from '$lib/server/repo';
import { parseMoney } from '$lib/money';

export const load: PageServerLoad = () => ({ debts: listDebts(), synced: bankLinkedBillIds() });

export const actions: Actions = {
	balance: async ({ request }) => {
		const f = await request.formData();
		const bill = getBill(Number(f.get('bill_id')));
		const amount = parseMoney(String(f.get('balance') ?? ''));
		if (!bill) return fail(400, { error: 'Unknown account.', id: null });
		if (amount === null) return fail(400, { error: 'Enter what you owe, like 3250.00.', id: bill.id });
		setBalance(bill.id, amount);
		return { saved: bill.id };
	}
};
