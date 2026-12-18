import express from 'express';
import QRCode from 'qrcode';
import { connectDB } from './db.js';
import Model from './models/data.js';
import { handleMessage } from './bot.js';
import { sendDueReminders, startReminderScheduler } from './reminders.js';
import { getStatus, startWhatsApp } from './whatsapp/client.js';

const app = express();

app.get('/', (_req, res) => {
	res.json({ ok: true, whatsapp: getStatus().status });
});

// Open this in a browser to link the bot's WhatsApp account when it isn't linked yet.
app.get('/qr', async (_req, res) => {
	const { status, qr } = getStatus();
	if (status === 'connected') return res.send('<h2>WhatsApp is already connected ✅</h2>');
	if (!qr) return res.send('<meta http-equiv="refresh" content="3"><h2>Waiting for QR code…</h2>');
	const img = await QRCode.toDataURL(qr, { width: 360 });
	res.send(
		`<meta http-equiv="refresh" content="15"><body style="font-family:sans-serif;text-align:center">` +
			`<h2>Scan with WhatsApp → Linked devices → Link a device</h2><img src="${img}"/></body>`,
	);
});

/** Old Green API records stored phones as "<number>@c.us"; normalise them to plain numbers. */
const migrateLegacyPhones = async () => {
	const legacy = await Model.find({ phone: /@c\.us$/ });
	for (const doc of legacy) {
		await Model.updateOne({ _id: doc._id }, { $set: { phone: doc.phone.replace(/@c\.us$/, '') } });
	}
	if (legacy.length) console.log(`Migrated ${legacy.length} legacy phone record(s)`);
};

const main = async () => {
	await connectDB();
	await migrateLegacyPhones();

	const port = Number(process.env.PORT || 4000);
	app.listen(port, () => console.log(`HTTP server on :${port} (QR at /qr)`));

	await startWhatsApp(handleMessage, () => {
		sendDueReminders().catch(console.error);
	});
	startReminderScheduler();
	startKeepAlive();
};

/**
 * Render's free plan sleeps a service after 15 minutes without inbound HTTP
 * traffic; the WhatsApp socket is outbound, so it doesn't count. Pinging our own
 * public URL goes through Render's proxy and keeps the instance awake.
 */
const startKeepAlive = () => {
	const url = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL;
	if (!url) return;
	setInterval(() => {
		fetch(url).catch(err => console.error('Keep-alive ping failed', err.message));
	}, 10 * 60 * 1000);
	console.log(`Keep-alive pinging ${url} every 10 minutes`);
};

main().catch(err => {
	console.error(err);
	process.exit(1);
});
