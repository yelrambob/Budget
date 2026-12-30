import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { canBackup } from '$lib/server/quit';
import { reminderSettings, reminderText, saveReminderSettings, sendReminder } from '$lib/server/reminders';

export const load: PageServerLoad = (event) => ({
	reminder: reminderSettings(),
	preview: reminderText(),
	canBackup: canBackup(event),
	// The Android app adds this to its browser name, and opens its own menu for budget-app: links.
	inAndroidApp: event.request.headers.get('user-agent')?.includes('BudgetAndroid') ?? false
});

function read(f: FormData) {
	const topic = String(f.get('topic') ?? '').trim();
	const server = String(f.get('server') ?? '').trim() || 'https://ntfy.sh';
	const day = Number(f.get('day'));
	const hour = Number(f.get('hour'));
	if (!/^[A-Za-z0-9_-]{6,64}$/.test(topic))
		return { error: 'The topic name can use letters, numbers, - and _ (6 to 64 characters).' } as const;
	try {
		const u = new URL(server);
		if (!['https:', 'http:'].includes(u.protocol)) throw 0;
	} catch {
		return { error: 'The server should look like https://ntfy.sh' } as const;
	}
	if (!(day >= 0 && day <= 6) || !(hour >= 0 && hour <= 23)) return { error: 'Pick a day and time.' } as const;
	return { value: { enabled: !!f.get('enabled'), topic, server, day, hour } } as const;
}

export const actions: Actions = {
	save: async ({ request }) => {
		const r = read(await request.formData());
		if ('error' in r) return fail(400, { error: r.error });
		saveReminderSettings(r.value);
		return { message: r.value.enabled ? 'Saved. The weekly reminder is on.' : 'Saved. The weekly reminder is off.' };
	},
	test: async ({ request }) => {
		const r = read(await request.formData());
		if ('error' in r) return fail(400, { error: r.error });
		saveReminderSettings(r.value);
		try {
			await sendReminder('Budget: test of your weekly reminder');
			return { message: 'Sent! It should show up on your phone in a few seconds.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
