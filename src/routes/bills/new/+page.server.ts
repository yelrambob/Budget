import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createBill, listCategories } from '$lib/server/repo';
import { parseBill } from '$lib/server/forms';

export const load: PageServerLoad = () => ({ categories: listCategories() });

export const actions: Actions = {
	save: async ({ request }) => {
		const parsed = parseBill(await request.formData());
		if (!parsed.ok) return fail(400, { error: parsed.error });
		createBill(parsed.value);
		redirect(303, '/bills');
	}
};
