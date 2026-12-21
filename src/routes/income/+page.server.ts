import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createIncome, deleteIncome, listIncome, receivedByMonth, recentAverages, updateIncome } from '$lib/server/repo';
import { parseIncome } from '$lib/server/forms';
import { currentMonth } from '$lib/schedule';

export const load: PageServerLoad = () => {
	const { y, m } = currentMonth();
	return { income: listIncome(), averages: recentAverages(), history: receivedByMonth(y, m, 3) };
};

export const actions: Actions = {
	save: async ({ request }) => {
		const f = await request.formData();
		const parsed = parseIncome(f);
		const id = Number(f.get('id')) || null;
		if (!parsed.ok) return fail(400, { error: parsed.error, id });
		if (id) updateIncome(id, parsed.value);
		else createIncome(parsed.value);
		return { saved: true };
	},
	delete: async ({ request }) => {
		const f = await request.formData();
		deleteIncome(Number(f.get('id')));
	}
};
