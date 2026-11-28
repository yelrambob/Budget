import type { PageServerLoad } from './$types';
import { listBills, listCategories } from '$lib/server/repo';

export const load: PageServerLoad = () => ({ bills: listBills(), categories: listCategories() });
