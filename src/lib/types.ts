export interface Category {
	id: number;
	name: string;
	icon: string;
	color: string;
	sort: number;
}

export interface Bill {
	id: number;
	name: string;
	amount_cents: number;
	category_id: number | null;
	frequency: string;
	start_date: string;
	kind: 'fixed' | 'variable';
	autopay: number;
	notes: string;
	active: number;
	/** What's still owed, for credit cards and loans; null when not tracked. */
	balance_cents: number | null;
	/** Interest rate (APR) in hundredths of a percent: 2499 = 24.99%. */
	apr_bp: number | null;
	/** YYYY-MM-DD the balance was last entered by hand. */
	balance_updated: string | null;
	/** 1 = counts toward practical net worth. */
	practical: number;
}

export interface Income {
	id: number;
	name: string;
	amount_cents: number;
	frequency: string;
	start_date: string;
	kind: 'fixed' | 'variable';
	notes: string;
	/** 1 = for variable income, the estimate follows the average of the last 3 payments received. */
	auto_estimate: number;
	active: number;
	/** What to expect per payment: amount_cents, or the recent average when auto_estimate is on. Computed. */
	estimate_cents?: number;
}

export interface Receipt {
	id: number;
	income_id: number | null;
	expected_date: string | null;
	received_date: string;
	amount_cents: number;
	note: string;
}

/** A scheduled income date in the month, and what actually came in for it. */
export interface ExpectedIncome {
	income: Income;
	date: string;
	received: Receipt | null;
}

/** Money received that wasn't tied to a scheduled date. */
export interface ExtraReceipt extends Receipt {
	income_name: string | null;
}

export interface DueItem {
	bill: Bill;
	category: Category | null;
	due_date: string;
	paid: { amount_cents: number; paid_at: string } | null;
}
