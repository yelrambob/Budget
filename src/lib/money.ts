const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const money = (cents: number) => fmt.format(cents / 100);

/** "1,234.56" / "$45" / "12.5" -> cents, or null if not a valid amount. */
export function parseMoney(input: unknown): number | null {
	if (typeof input !== 'string') return null;
	const cleaned = input.replace(/[$,\s]/g, '');
	if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
	return Math.round(parseFloat(cleaned) * 100);
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2);
