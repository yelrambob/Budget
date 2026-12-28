import { parseMoney } from '$lib/money';
import { FREQUENCIES, INCOME_FREQUENCIES } from '$lib/schedule';
import type { BillInput } from './repo';
import type { Income } from '$lib/types';

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

export function parseBill(f: FormData): Result<BillInput> {
	const name = str(f, 'name');
	const amount = parseMoney(str(f, 'amount'));
	const frequency = str(f, 'frequency');
	const start_date = str(f, 'start_date');
	const categoryRaw = str(f, 'category_id');
	const kind = str(f, 'kind') === 'variable' ? 'variable' : 'fixed';

	if (!name) return { ok: false, error: 'Give the bill a name.' };
	if (amount === null) return { ok: false, error: 'Enter an amount like 45.99.' };
	if (!(frequency in FREQUENCIES)) return { ok: false, error: 'Pick how often it repeats.' };
	if (!isDate(start_date)) return { ok: false, error: 'Pick the (next) due date.' };

	// Balance tracking (credit cards, loans): optional.
	const tracks = !!f.get('tracks_balance');
	const balance = tracks ? parseMoney(str(f, 'balance')) : null;
	if (tracks && balance === null) return { ok: false, error: 'Enter what you owe, like 3250.00.' };
	const aprRaw = tracks ? str(f, 'apr').replace('%', '') : '';
	const apr = aprRaw ? Number(aprRaw) : null;
	if (apr !== null && (!isFinite(apr) || apr < 0 || apr > 100))
		return { ok: false, error: 'Enter the interest rate as a percent, like 24.99, or leave it blank.' };

	return {
		ok: true,
		value: {
			name,
			amount_cents: amount,
			category_id: categoryRaw ? Number(categoryRaw) : null,
			frequency,
			start_date,
			kind,
			autopay: f.get('autopay') ? 1 : 0,
			notes: str(f, 'notes'),
			active: f.has('active') ? (f.get('active') ? 1 : 0) : 1,
			balance_cents: balance,
			apr_bp: apr === null ? null : Math.round(apr * 100)
		}
	};
}

export function parseIncome(f: FormData): Result<Omit<Income, 'id' | 'estimate_cents'>> {
	const name = str(f, 'name');
	const amount = parseMoney(str(f, 'amount'));
	const frequency = str(f, 'frequency');
	const start_date = str(f, 'start_date');
	const kind = str(f, 'kind') === 'variable' ? 'variable' : 'fixed';

	if (!name) return { ok: false, error: 'Give the income a name, e.g. "Paycheck".' };
	if (amount === null)
		return { ok: false, error: kind === 'variable' ? 'Enter your best guess per payment, like 1800.00.' : 'Enter an amount like 2500.00.' };
	if (!(frequency in INCOME_FREQUENCIES)) return { ok: false, error: 'Pick how often you get paid.' };
	if (!isDate(start_date)) return { ok: false, error: 'Pick a pay date.' };

	return { ok: true, value: { name, amount_cents: amount, frequency, start_date, kind, notes: str(f, 'notes').slice(0, 1000), auto_estimate: kind === 'variable' && f.get('auto_estimate') ? 1 : 0, active: 1 } };
}

export { isDate };
