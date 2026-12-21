/**
 * Minimal SimpleFIN client (https://www.simplefin.org/protocol.html).
 *
 * A setup token is a base64-encoded "claim URL". POSTing to it once returns an access URL
 * with credentials in it (https://user:pass@host/path), which is what we keep and use.
 */

export interface SfTransaction {
	id: string;
	posted: number;
	amount: string;
	description?: string;
	payee?: string;
	memo?: string;
	pending?: boolean;
}

export interface SfAccount {
	id: string;
	name: string;
	currency?: string;
	balance: string;
	'balance-date'?: number;
	org?: { name?: string; domain?: string };
	transactions?: SfTransaction[];
}

export interface SfResponse {
	accounts: SfAccount[];
	errors: string[];
}

/** Only https, except plain http to this machine (for testing against a local mock). */
function checkUrl(raw: string): URL {
	let u: URL;
	try {
		u = new URL(raw);
	} catch {
		throw new Error("That doesn't look like a SimpleFIN setup token.");
	}
	const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
	if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) {
		throw new Error("That doesn't look like a SimpleFIN setup token.");
	}
	return u;
}

/** Exchange a setup token for an access URL. A setup token works only once. */
export async function claim(setupToken: string): Promise<string> {
	let claimUrl: string;
	try {
		claimUrl = Buffer.from(setupToken.trim(), 'base64').toString('utf8').trim();
	} catch {
		throw new Error("That doesn't look like a SimpleFIN setup token.");
	}
	checkUrl(claimUrl);

	let res: Response;
	try {
		res = await fetch(claimUrl, { method: 'POST', headers: { 'Content-Length': '0' } });
	} catch {
		throw new Error("Couldn't reach SimpleFIN. Check this computer's internet connection and try again.");
	}
	if (res.status === 403) {
		throw new Error(
			'SimpleFIN says this setup token was already used or is invalid. Make a new one on the SimpleFIN Bridge site and paste that.'
		);
	}
	if (!res.ok) throw new Error(`SimpleFIN refused the setup token (error ${res.status}).`);

	const access = (await res.text()).trim();
	const u = checkUrl(access);
	if (!u.username) throw new Error('SimpleFIN sent back something unexpected. Try a new setup token.');
	return access;
}

/** Fetch accounts, with posted transactions since startDate (unix seconds). */
export async function fetchAccounts(accessUrl: string, startDate: number): Promise<SfResponse> {
	const u = checkUrl(accessUrl);
	const auth = Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString('base64');
	u.username = '';
	u.password = '';
	const base = u.toString().replace(/\/$/, '');
	const url = `${base}/accounts?start-date=${Math.floor(startDate)}`;

	let res: Response;
	try {
		res = await fetch(url, { headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(60_000) });
	} catch {
		throw new Error("Couldn't reach SimpleFIN. Check this computer's internet connection.");
	}
	if (res.status === 403) {
		throw new Error('SimpleFIN no longer accepts this link (it may have been revoked). Disconnect and link again.');
	}
	if (res.status === 402) throw new Error('SimpleFIN says your subscription needs payment.');
	if (!res.ok) throw new Error(`SimpleFIN returned error ${res.status}. Try again later.`);

	const body = (await res.json()) as { accounts?: SfAccount[]; errors?: unknown[]; errlist?: { msg?: string }[] };
	const errors = [
		...(body.errors ?? []).map(String),
		...(body.errlist ?? []).map((e) => e?.msg ?? '').filter(Boolean)
	];
	return { accounts: body.accounts ?? [], errors };
}
