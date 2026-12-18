import Model from './models/data.js';
import { getStatus, sendText, toJid } from './whatsapp/client.js';

const DAY_MS = 1000 * 60 * 60 * 24;
const TIMEZONE = process.env.REMINDER_TIMEZONE || 'Asia/Kolkata';
const REMINDER_HOUR = Number(process.env.REMINDER_HOUR ?? 9); // local hour in TIMEZONE
const CHECK_EVERY_MS = 15 * 60 * 1000;

/** "YYYY-MM-DD" and hour for a date in the reminder timezone. */
const localParts = (d: Date) => {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: TIMEZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(d);
	const get = (t: string) => parts.find(p => p.type === t)!.value;
	return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
};

let running = false;

/**
 * Sends at most one reminder per person per day, from day 26 to day 36 after
 * their last period. Safe to call repeatedly: it tracks lastReminderAt, so a
 * restart or a missed run never double-sends and simply catches up.
 */
export const sendDueReminders = async () => {
	if (running || getStatus().status !== 'connected') return;
	const now = new Date();
	const today = localParts(now);
	if (today.hour < REMINDER_HOUR) return;

	running = true;
	try {
		const records = await Model.find({ date: { $lte: new Date(now.getTime() - 26 * DAY_MS) } });
		for (const record of records) {
			if (!record.phone || !record.date) continue;
			const days = Math.floor((now.getTime() - record.date.getTime()) / DAY_MS);
			if (days < 26 || days > 36) continue;
			if (record.lastReminderAt && localParts(record.lastReminderAt).day === today.day) continue;

			try {
				await sendText(
					toJid(record.phone),
					`Hey there! 🌼 Flow Friend is Back with a friendly reminder: Your period is around the corner. It's been ${days} days since your last one.\n\nJust reply with "Got my period" to update your date.`,
				);
				await Model.updateOne({ _id: record._id }, { $set: { lastReminderAt: now } });
				console.log(`Reminder sent to ${record.phone} (day ${days})`);
				await new Promise(r => setTimeout(r, 2000 + Math.random() * 3000)); // be gentle with WhatsApp
			} catch (err) {
				console.error(`Failed to send reminder to ${record.phone}`, err);
			}
		}
	} finally {
		running = false;
	}
};

export const startReminderScheduler = () => {
	setInterval(() => sendDueReminders().catch(console.error), CHECK_EVERY_MS);
};
