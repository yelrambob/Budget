import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { deleteBill, getBill, listCategories, updateBill } from '$lib/server/repo';
import { parseBill } from '$lib/server/forms';

export const load: PageServerLoad = ({ params }) => {
	const bill = getBill(Number(params.id));
	if (!bill) error(404, 'Bill not found');
	return { bill, categories: listCategories() };
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const parsed = parseBill(await request.formData());
		if (!parsed.ok) return fail(400, { error: parsed.error });
		updateBill(Number(params.id), parsed.value);
		redirect(303, '/bills');
	},
	delete: async ({ params }) => {
		deleteBill(Number(params.id));
		redirect(303, '/bills');
	}
};
