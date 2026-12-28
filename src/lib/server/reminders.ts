import { randomBytes } from 'node:crypto';
import { getSetting, setSetting } from './settings';
import { monthOverview } from './repo';
import { money } from '$lib/money';
import { shortDate, toISO } from '$lib/schedule';

/**
 * Weekly "what's coming up" notification, sent through ntfy (https://ntfy.sh): a free app for
 * iPhone and Android. Budget posts a message to a topic; the phone (and a paired watch) shows it.
 */

export interface ReminderSettings {
	enabled: boolean;
	server: string;
	topic: string;
	/** 0 = Sunday … 6 = Saturday */
	day: number;
	hour: number;
	lastSent: string | null;
	lastError: string | null;
}

export function reminderSettings(): ReminderSettings {
	let topic = getSetting('ntfy_topic');
	if (!topic) {
		// Hard to guess, since anyone who knows a topic name on ntfy.sh can read it.
		topic = `budget-${randomBytes(9).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
		setSetting('ntfy_topic', topic);
	}
	return {
		enabled: getSetting('reminder_enabled') === '1',
		server: getSetting('ntfy_server') ?? 'https://ntfy.sh',
		topic,
		day: Number(getSetting('reminder_day') ?? 1),
		hour: Number(getSetting('reminder_hour') ?? 8),
		lastSent: getSetting('reminder_last_sent'),
		lastError: getSetting('reminder_last_error')
	};
}

const iso = (d: Date) => toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());

/** The date of this week's reminder (the latest `day` on or before today), and the moment it's due. */
function thisWeeksSlot(s: ReminderSettings, now = new Date()) {
	const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() - s.day + 7) % 7), s.hour);
	return { key: iso(d), due: d };
}

export function saveReminderSettings(input: { enabled: boolean; server: string; topic: string; day: number; hour: number }) {
	setSetting('reminder_enabled', input.enabled ? '1' : '0');
	setSetting('ntfy_server', input.server.replace(/\/+$/, '') || 'https://ntfy.sh');
	setSetting('ntfy_topic', input.topic);
	setSetting('reminder_day', String(input.day));
	setSetting('reminder_hour', String(input.hour));
	// If this week's time has already passed, start with next week rather than sending right away.
	const slot = thisWeeksSlot(reminderSettings());
	if (new Date() >= slot.due) setSetting('reminder_last_sent', slot.key);
}

/** Bills due and income expected in the next 7 days (today included), plus bills still unpaid from before. */
export function upcoming(now = new Date()) {
	const today = iso(now);
	const end = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6));
	const months = [
		{ y: now.getFullYear(), m: now.getMonth() + 1 },
		{ y: new Date(now.getFullYear(), now.getMonth() + 1, 1).getFullYear(), m: new Date(now.getFullYear(), now.getMonth() + 1, 1).getMonth() + 1 }
	];
	const bills: { date: string; name: string; cents: number; estimate: boolean; autopay: boolean }[] = [];
	const overdue: typeof bills = [];
	const income: { date: string; name: string; cents: number; estimate: boolean }[] = [];
	for (const [i, { y, m }] of months.entries()) {
		const o = monthOverview(y, m);
		for (const d of o.due) {
			if (d.paid) continue;
			const item = {
				date: d.due_date,
				name: d.bill.name,
				cents: d.bill.amount_cents,
				estimate: d.bill.kind === 'variable',
				autopay: !!d.bill.autopay
			};
			if (d.due_date >= today && d.due_date <= end) bills.push(item);
			else if (i === 0 && d.due_date < today) overdue.push(item);
		}
		for (const it of o.incomeItems) {
			if (it.received || it.date < today || it.date > end) continue;
			income.push({
				date: it.date,
				name: it.income.name,
				cents: it.income.estimate_cents ?? it.income.amount_cents,
				estimate: it.income.kind === 'variable'
			});
		}
	}
	const total = bills.reduce((s, b) => s + b.cents, 0);
	return { bills, overdue, income, total, from: today, to: end };
}

const day = (isoDate: string) => shortDate(isoDate).replace(',', '');

export function reminderText(now = new Date()) {
	const u = upcoming(now);
	const lines: string[] = [];
	if (u.bills.length === 0) lines.push('Nothing due in the next 7 days.');
	else {
		lines.push(`Due in the next 7 days: ${money(u.total)}`);
		for (const b of u.bills) {
			lines.push(`• ${day(b.date)}: ${b.name} ${b.estimate ? '~' : ''}${money(b.cents)}${b.autopay ? ' (autopay)' : ''}`);
		}
	}
	if (u.overdue.length) {
		lines.push('', 'Still unpaid:');
		for (const b of u.overdue) lines.push(`• ${b.name} ${b.estimate ? '~' : ''}${money(b.cents)} (was due ${day(b.date)})`);
	}
	if (u.income.length) {
		lines.push('', 'Coming in:');
		for (const i of u.income) lines.push(`• ${day(i.date)}: ${i.name} ${i.estimate ? '~' : ''}${money(i.cents)}`);
	}
	return lines.join('\n');
}

/** Send the weekly summary now. Throws with a readable message on failure. */
export async function sendReminder(title = 'Budget: this week') {
	const s = reminderSettings();
	let res: Response;
	try {
		res = await fetch(`${s.server}/${encodeURIComponent(s.topic)}`, {
			method: 'POST',
			body: reminderText(),
			headers: { Title: title, Tags: 'calendar', Priority: 'default' },
			signal: AbortSignal.timeout(20_000)
		});
	} catch {
		const msg = `Couldn't reach ${s.server}. Check this computer's internet connection.`;
		setSetting('reminder_last_error', msg);
		throw new Error(msg);
	}
	if (!res.ok) {
		const msg = `${s.server} refused the notification (error ${res.status}).`;
		setSetting('reminder_last_error', msg);
		throw new Error(msg);
	}
	setSetting('reminder_last_error', null);
}

let sending = false;
/** Called every few minutes: send this week's reminder once its time has come (or as soon as Budget runs after). */
export async function checkReminder(now = new Date()) {
	const s = reminderSettings();
	if (!s.enabled || sending) return;
	const slot = thisWeeksSlot(s, now);
	if (now < slot.due || s.lastSent === slot.key) return;
	sending = true;
	try {
		await sendReminder();
		setSetting('reminder_last_sent', slot.key);
	} catch {
		// Error saved; try again on the next check.
	} finally {
		sending = false;
	}
}
