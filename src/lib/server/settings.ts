import { db } from './db';

export const getSetting = (key: string) =>
	(db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;

export const setSetting = (key: string, value: string | null) =>
	value === null
		? db.prepare('DELETE FROM settings WHERE key = ?').run(key)
		: db
				.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
				.run(key, value);
