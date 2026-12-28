import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { bankStatus } from '$lib/server/bank';

// The Bank page was split into Accounts (linking, balances, net worth) and Activity (transactions).
export const load: PageServerLoad = () => {
	redirect(307, bankStatus().linked ? '/activity' : '/accounts');
};
