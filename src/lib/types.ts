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
}

export interface Income {
	id: number;
	name: string;
	amount_cents: number;
	frequency: string;
	start_date: string;
	active: number;
}

export interface DueItem {
	bill: Bill;
	category: Category | null;
	due_date: string;
	paid: { amount_cents: number; paid_at: string } | null;
}
