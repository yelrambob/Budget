/** Common bills offered as one-tap presets when adding a bill. `category` matches a default category name. */
export const PRESETS: { name: string; category: string; kind?: 'fixed' | 'variable'; frequency?: string }[] = [
	{ name: 'Rent', category: 'Housing' },
	{ name: 'Mortgage', category: 'Housing' },
	{ name: "Renter's Insurance", category: 'Housing' },
	{ name: 'Electric', category: 'Utilities & Bills', kind: 'variable' },
	{ name: 'Gas / Heating', category: 'Utilities & Bills', kind: 'variable' },
	{ name: 'Water', category: 'Utilities & Bills', kind: 'variable' },
	{ name: 'Internet', category: 'Utilities & Bills' },
	{ name: 'Phone', category: 'Utilities & Bills' },
	{ name: 'Credit Card', category: 'Credit Cards & Debt', kind: 'variable' },
	{ name: 'Car Loan', category: 'Credit Cards & Debt' },
	{ name: 'Student Loan', category: 'Credit Cards & Debt' },
	{ name: 'Netflix', category: 'Subscriptions & Streaming' },
	{ name: 'Hulu', category: 'Subscriptions & Streaming' },
	{ name: 'Disney+', category: 'Subscriptions & Streaming' },
	{ name: 'Max', category: 'Subscriptions & Streaming' },
	{ name: 'YouTube Premium', category: 'Subscriptions & Streaming' },
	{ name: 'Spotify', category: 'Subscriptions & Streaming' },
	{ name: 'Apple Music', category: 'Subscriptions & Streaming' },
	{ name: 'iCloud', category: 'Subscriptions & Streaming' },
	{ name: 'Amazon Prime', category: 'Subscriptions & Streaming', frequency: 'yearly' },
	{ name: 'Car Insurance', category: 'Transportation' },
	{ name: 'Gas (Car)', category: 'Transportation', kind: 'variable' },
	{ name: 'Groceries', category: 'Food', kind: 'variable', frequency: 'weekly' },
	{ name: 'Health Insurance', category: 'Health' },
	{ name: 'Gym', category: 'Health' },
	{ name: 'Life Insurance', category: 'Insurance' },
	{ name: 'Childcare', category: 'Family & Personal' },
	{ name: 'Child Support', category: 'Family & Personal' },
	{ name: 'Alimony', category: 'Family & Personal' },
	{ name: 'Savings Transfer', category: 'Savings & Goals' }
];

/** Common income sources offered as one-tap presets when adding income. */
export const INCOME_PRESETS: { name: string; kind: 'fixed' | 'variable'; frequency: string }[] = [
	{ name: 'Paycheck', kind: 'variable', frequency: 'biweekly' },
	{ name: 'Child Support', kind: 'fixed', frequency: 'monthly' },
	{ name: 'Alimony', kind: 'fixed', frequency: 'monthly' },
	{ name: 'Commission / Tips', kind: 'variable', frequency: 'irregular' },
	{ name: 'Side Job', kind: 'variable', frequency: 'irregular' },
	{ name: 'Self-Employment', kind: 'variable', frequency: 'irregular' },
	{ name: 'Benefits', kind: 'fixed', frequency: 'monthly' },
	{ name: 'Tax Refund', kind: 'variable', frequency: 'once' }
];
