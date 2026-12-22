import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { assign, bankStatus, listAccounts, listTransactions, setTxMemo, undo, type TxFilter } from '$lib/server/bank';
import { listBills, listIncome } from '$lib/server/repo';

const SHOWS = ['all', 'check', 'bills', 'income', 'ignored', 'other'] as const;

export const load: PageServerLoad = ({ url }) => {
	const p = url.searchParams;
	const showRaw = p.get('show') ?? 'all';
	const filter: TxFilter = {
		account: p.get('account') || undefined,
		q: (p.get('q') ?? '').trim() || undefined,
		show: (SHOWS as readonly string[]).includes(showRaw) ? (showRaw as TxFilter['show']) : 'all',
		limit: Math.max(200, Number(p.get('limit')) || 200)
	};
	const review = listTransactions({ show: 'check', limit: 500 });
	return {
		filter,
		status: bankStatus(),
		review: review.rows,
		list: listTransactions(filter),
		accounts: listAccounts().map((a) => ({ id: a.id, name: a.nickname || a.name, org: a.org, role: a.role })),
		bills: listBills()
			.filter((b) => b.active)
			.map((b) => ({ id: b.id, name: b.name })),
		income: listIncome()
			.filter((i) => i.active)
			.map((i) => ({ id: i.id, name: i.name }))
	};
};

export const actions: Actions = {
	assign: async ({ request }) => {
		const f = await request.formData();
		const target = String(f.get('target') ?? '');
		if (!/^(bill:\d+|income:\d+|ignore)$/.test(target)) return fail(400, { error: 'Pick what this is.' });
		assign(String(f.get('account_id')), String(f.get('id')), target, !!f.get('remember'), String(f.get('rule_text') ?? ''));
	},
	undo: async ({ request }) => {
		const f = await request.formData();
		undo(String(f.get('account_id')), String(f.get('id')));
	},
	memo: async ({ request }) => {
		const f = await request.formData();
		setTxMemo(String(f.get('account_id')), String(f.get('id')), String(f.get('memo') ?? ''));
	}
};
