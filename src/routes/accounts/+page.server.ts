import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	bankStatus,
	deleteRule,
	link,
	listAccounts,
	listRules,
	setAccountRole,
	setNickname,
	sync,
	unlink,
	updateAccountDetails,
	updateRule
} from '$lib/server/bank';
import { netWorth, setBillPractical } from '$lib/server/networth';
import { getBill, listBills, listIncome, updateBill } from '$lib/server/repo';

export const load: PageServerLoad = () => {
	const status = bankStatus();
	return {
		status,
		worth: netWorth(),
		accounts: status.linked ? listAccounts() : [],
		rules: listRules(),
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

/** "24.99" or "4.5%" -> 2499 / 450; blank -> null; anything else -> undefined (invalid). */
function parseRate(raw: string): number | null | undefined {
	const s = raw.replace('%', '').trim();
	if (!s) return null;
	const n = Number(s);
	return isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : undefined;
}

export const actions: Actions = {
	link: async ({ request }) => {
		const token = String((await request.formData()).get('token') ?? '').trim();
		if (!token) return fail(400, { linkError: 'Paste your SimpleFIN setup token.' });
		try {
			return { message: `Linked! ${syncMessage(await link(token))}` };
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
	role: async ({ request }) => {
		const f = await request.formData();
		const [role, billId] = String(f.get('use') ?? 'cash').split(':');
		setAccountRole(String(f.get('id')), role, billId ? Number(billId) : null);
	},
	details: async ({ request }) => {
		const f = await request.formData();
		const id = String(f.get('id'));
		const kind = String(f.get('kind'));
		const rate = parseRate(String(f.get('rate') ?? ''));
		if (rate === undefined) return fail(400, { detailsError: 'Enter the rate as a percent, like 24.99, or leave it blank.', id });
		const note = String(f.get('note') ?? '');
		const practical = !!f.get('practical');

		if (kind === 'bill') {
			const bill = getBill(Number(id));
			if (!bill) return fail(400, { detailsError: 'Unknown card or loan.', id });
			updateBill(bill.id, { ...bill, notes: note.trim().slice(0, 1000), apr_bp: rate });
			setBillPractical(bill.id, practical);
		} else {
			setNickname(id, String(f.get('nickname') ?? ''));
			updateAccountDetails(id, { note, rate_bp: rate, practical });
		}
		return { saved: id };
	},
	practical: async ({ request }) => {
		const f = await request.formData();
		const id = String(f.get('id'));
		const on = f.get('on') === '1';
		if (f.get('kind') === 'bill') setBillPractical(Number(id), on);
		else {
			const a = listAccounts().find((x) => x.id === id);
			if (a) updateAccountDetails(id, { note: a.note, rate_bp: a.rate_bp, practical: on });
		}
	},
	rule: async ({ request }) => {
		const f = await request.formData();
		const target = String(f.get('target') ?? '');
		if (!/^(bill:\d+|income:\d+|ignore)$/.test(target)) return fail(400, { ruleError: 'Pick what it should do.' });
		updateRule(String(f.get('old')), String(f.get('text') ?? ''), target);
	},
	deleteRule: async ({ request }) => {
		deleteRule(String((await request.formData()).get('pattern')));
	}
};
