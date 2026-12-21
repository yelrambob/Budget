import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	assign,
	bankStatus,
	link,
	listAccounts,
	listHandled,
	listOther,
	listReview,
	setAccountRole,
	setNickname,
	sync,
	undo,
	unlink
} from '$lib/server/bank';
import { listBills, listIncome } from '$lib/server/repo';

export const load: PageServerLoad = () => {
	const status = bankStatus();
	return {
		status,
		accounts: status.linked ? listAccounts() : [],
		review: listReview(),
		other: listOther(),
		handled: listHandled(),
		bills: listBills()
			.filter((b) => b.active)
			.map((b) => ({ id: b.id, name: b.name, balance: b.balance_cents !== null })),
		income: listIncome()
			.filter((i) => i.active)
			.map((i) => ({ id: i.id, name: i.name }))
	};
};

const syncMessage = (r: { added: number; matched: number }) =>
	r.added === 0
		? 'Up to date: no new transactions.'
		: `Downloaded ${r.added} new transaction${r.added === 1 ? '' : 's'}${r.matched ? `, ${r.matched} matched automatically` : ''}.`;

export const actions: Actions = {
	link: async ({ request }) => {
		const token = String((await request.formData()).get('token') ?? '').trim();
		if (!token) return fail(400, { linkError: 'Paste your SimpleFIN setup token.' });
		try {
			const r = await link(token);
			return { message: `Linked! ${syncMessage(r)}` };
		} catch (e) {
			return fail(400, { linkError: (e as Error).message });
		}
	},
	sync: async () => {
		try {
			return { message: syncMessage(await sync()) };
		} catch (e) {
			return fail(400, { syncError: (e as Error).message });
		}
	},
	unlink: async () => {
		unlink();
		return { message: 'Disconnected. Your bills, income and payments are unchanged.' };
	},
	account: async ({ request }) => {
		const f = await request.formData();
		const [role, billId] = String(f.get('use') ?? 'cash').split(':');
		setAccountRole(String(f.get('id')), role, billId ? Number(billId) : null);
	},
	rename: async ({ request }) => {
		const f = await request.formData();
		setNickname(String(f.get('id')), String(f.get('nickname') ?? ''));
	},
	assign: async ({ request }) => {
		const f = await request.formData();
		const target = String(f.get('target') ?? '');
		if (!/^(bill:\d+|income:\d+|ignore)$/.test(target)) return fail(400, { reviewError: 'Pick what this is.' });
		assign(String(f.get('account_id')), String(f.get('id')), target, !!f.get('remember'));
	},
	undo: async ({ request }) => {
		const f = await request.formData();
		undo(String(f.get('account_id')), String(f.get('id')));
	}
};
