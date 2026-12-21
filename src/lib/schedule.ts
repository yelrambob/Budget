export const FREQUENCIES = {
	weekly: 'Weekly',
	biweekly: 'Every 2 weeks',
	monthly: 'Monthly',
	quarterly: 'Every 3 months',
	yearly: 'Yearly',
	once: 'One time'
} as const;

export type Frequency = keyof typeof FREQUENCIES;

/** Income can also have no set schedule: you log each payment as it arrives. */
export const INCOME_FREQUENCIES = { ...FREQUENCIES, irregular: 'No set schedule' } as const;
export type IncomeFrequency = keyof typeof INCOME_FREQUENCIES;

export interface Recurring {
	frequency: string;
	start_date: string; // YYYY-MM-DD, the first due date
}

const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function parse(iso: string) {
	const [y, m, d] = iso.split('-').map(Number);
	return { y, m, d };
}

/** Every date (YYYY-MM-DD) the item falls due within the given month (m is 1-12). */
export function occurrencesInMonth(item: Recurring, y: number, m: number): string[] {
	const s = parse(item.start_date);
	const monthsSinceStart = (y - s.y) * 12 + (m - s.m);
	if (monthsSinceStart < 0) return [];

	const sameDay = () => [toISO(y, m, Math.min(s.d, daysInMonth(y, m)))];

	switch (item.frequency) {
		case 'monthly':
			return sameDay();
		case 'quarterly':
			return monthsSinceStart % 3 === 0 ? sameDay() : [];
		case 'yearly':
			return monthsSinceStart % 12 === 0 ? sameDay() : [];
		case 'once':
			return monthsSinceStart === 0 ? [item.start_date] : [];
		case 'weekly':
		case 'biweekly': {
			const step = item.frequency === 'weekly' ? 7 : 14;
			const dayMs = 86_400_000;
			const start = Date.UTC(s.y, s.m - 1, s.d);
			const monthStart = Date.UTC(y, m - 1, 1);
			const monthEnd = Date.UTC(y, m - 1, daysInMonth(y, m));
			const skip = Math.max(0, Math.ceil((monthStart - start) / (step * dayMs)));
			const out: string[] = [];
			for (let t = start + skip * step * dayMs; t <= monthEnd; t += step * dayMs) {
				const d = new Date(t);
				out.push(toISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()));
			}
			return out;
		}
		default:
			return [];
	}
}

/** Approximate monthly cost, for "what do my bills cost per month" summaries. */
export function monthlyEquivalent(amountCents: number, frequency: string): number {
	const perYear: Record<string, number> = {
		weekly: 52,
		biweekly: 26,
		monthly: 12,
		quarterly: 4,
		yearly: 1,
		once: 0
	};
	return Math.round((amountCents * (perYear[frequency] ?? 0)) / 12);
}

export function currentMonth() {
	const now = new Date();
	return { y: now.getFullYear(), m: now.getMonth() + 1 };
}

export function todayISO() {
	const now = new Date();
	return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function monthLabel(y: number, m: number) {
	return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function shortDate(iso: string) {
	const { y, m, d } = parse(iso);
	return new Date(y, m - 1, d).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});
}

/**
 * Months to pay off a balance at a fixed monthly payment and APR (in hundredths of a percent).
 * Returns null if the payment doesn't cover the interest, so it would never be paid off.
 */
export function payoffMonths(balanceCents: number, aprBp: number | null, monthlyCents: number): number | null {
	if (balanceCents <= 0) return 0;
	if (monthlyCents <= 0) return null;
	const r = (aprBp ?? 0) / 10000 / 12;
	if (r === 0) return Math.ceil(balanceCents / monthlyCents);
	if (monthlyCents <= balanceCents * r) return null;
	return Math.ceil(-Math.log(1 - (r * balanceCents) / monthlyCents) / Math.log(1 + r));
}

/** Rough interest charged per month on a balance. */
export const monthlyInterest = (balanceCents: number, aprBp: number | null) =>
	Math.round((balanceCents * (aprBp ?? 0)) / 10000 / 12);
