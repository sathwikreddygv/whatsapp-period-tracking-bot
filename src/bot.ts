import Model from './models/data.js';
import { sendText, type IncomingText } from './whatsapp/client.js';

const comforting_messages_array = [
	`Meanwhile, remember to prioritize your comfort and well-being during this time. Whether it's taking things slow, getting some extra rest, or finding ways to relieve any discomfort.`,
	`I know it's definitely not the most pleasant experience. Take this time to pamper yourself a bit, maybe indulge in some self-care rituals or activities that help you feel better.`,
	`I know it's not easy dealing with all the discomfort and mood swings that come with it. Take as much time as you need to rest and take care of yourself.`,
];

const isValidDateFormat = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime());

const formatDate = (d: Date) => d.toDateString().substring(4, 15);

export const handleMessage = async ({ chatJid, phone, text }: IncomingText) => {
	const text_message = text.toLocaleLowerCase().trim();
	const reply = (body: string) => sendText(chatJid, body);
	console.log(`[${phone}] ${text_message}`);

	const existing = await Model.findOne({ phone });

	if (text_message.includes('got my period')) {
		await reply(
			`Hey, I hope you're doing okay 🌟. I noticed you mentioned your period – when did you start feeling it?\n\n` +
				`1 - Reply "Today"\n2 - Reply "Yesterday"\n3 - Enter a date (YYYY-MM-DD)`,
		);
		return;
	}

	const isToday = text_message.includes('today') || text_message === '1';
	const isYesterday = text_message.includes('yesterday') || text_message === '2';

	if (isToday || isYesterday || isValidDateFormat(text_message)) {
		let period_date = new Date();
		if (isYesterday) period_date.setDate(period_date.getDate() - 1);
		if (isValidDateFormat(text_message)) period_date = new Date(text_message);

		if (period_date.getTime() > Date.now()) {
			await reply(`That date is in the future 🤔. Please send a date on or before today (YYYY-MM-DD).`);
			return;
		}

		await Model.updateOne(
			{ phone },
			{ $set: { date: period_date }, $unset: { lastReminderAt: 1 } },
			{ upsert: true },
		);

		const comfort = comforting_messages_array[Math.floor(Math.random() * comforting_messages_array.length)];
		await reply(
			`Got it! I'll set a reminder ⏰ to check in with you next month. \n\n${comfort} \n\nJust say "Hi" to track your date! I'm here whenever you need.`,
		);
		return;
	}

	if (text_message === '3') {
		await reply(`Sure! Send me the date your period started in this format: YYYY-MM-DD (e.g. 2026-04-06).`);
		return;
	}

	if (existing?.date) {
		await reply(
			`Hey there, good to see you again! 😊 Guess what? I've got your back on the period front! Your last period started on ${formatDate(existing.date)}.\n\nWant to update your period date? Just reply with "Got my period"!`,
		);
	} else {
		await reply(
			"Hi there! I'm Flow Friend😃, your reliable period tracking bot `(created by Gv)`. I'm here to help you stay on top of your menstrual cycle with ease and convenience. Whether you're looking to track your cycle, or simply need a friendly reminder, I've got you covered. Let's work together to make managing your period a breeze!\n\nWhen you're ready to get started, simply reply with `Got my period` to set your date.",
		);
	}
};
