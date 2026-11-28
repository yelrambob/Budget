import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createCategory, deleteCategory, listCategories, updateCategory } from '$lib/server/repo';

export const load: PageServerLoad = () => ({ categories: listCategories() });

export const actions: Actions = {
	save: async ({ request }) => {
		const f = await request.formData();
		const id = Number(f.get('id')) || null;
		const name = String(f.get('name') ?? '').trim();
		const icon = String(f.get('icon') ?? '').trim() || '📦';
		const color = /^#[0-9a-f]{6}$/i.test(String(f.get('color'))) ? String(f.get('color')) : '#64748b';
		if (!name) return fail(400, { error: 'Category needs a name.', id });
		try {
			if (id) updateCategory(id, name, icon, color);
			else createCategory(name, icon, color);
		} catch {
			return fail(400, { error: `There's already a category called "${name}".`, id });
		}
		return { saved: true };
	},
	delete: async ({ request }) => {
		const f = await request.formData();
		deleteCategory(Number(f.get('id')));
	}
};
