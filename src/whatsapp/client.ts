import makeWASocket, {
	Browsers,
	DisconnectReason,
	isJidGroup,
	isJidStatusBroadcast,
	isLidUser,
	isPnUser,
	jidNormalizedUser,
	makeCacheableSignalKeyStore,
	type WAMessage,
	type WASocket,
} from 'baileys';
import { pino } from 'pino';
import QRCode from 'qrcode';
import { useMongoAuthState } from './mongoAuthState.js';

export type IncomingText = {
	/** JID to reply to (may be a phone JID or a @lid JID). */
	chatJid: string;
	/** Phone number without "+" when known, otherwise the @lid JID. */
	phone: string;
	text: string;
};

type Status = 'starting' | 'waiting_for_qr_scan' | 'connected' | 'disconnected';

const logger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'warn' });

let sock: WASocket | undefined;
let status: Status = 'starting';
let latestQr: string | undefined;

export const getStatus = () => ({ status, qr: latestQr });

const textOf = (msg: WAMessage) =>
	msg.message?.conversation ||
	msg.message?.extendedTextMessage?.text ||
	msg.message?.buttonsResponseMessage?.selectedDisplayText ||
	msg.message?.listResponseMessage?.title ||
	'';

/** Resolve the sender's phone number, even when WhatsApp addresses them by LID. */
const resolvePhone = async (msg: WAMessage): Promise<string> => {
	const jid = msg.key.remoteJid!;
	const candidates = [jid, msg.key.remoteJidAlt];
	for (const c of candidates) {
		if (c && isPnUser(c)) return jidNormalizedUser(c).split('@')[0];
	}
	if (isLidUser(jid) && sock) {
		const pn = await sock.signalRepository.lidMapping.getPNForLID(jid).catch(() => null);
		if (pn) return jidNormalizedUser(pn).split('@')[0];
	}
	return jidNormalizedUser(jid);
};

/** Turn a stored phone value back into a JID we can send to. */
export const toJid = (phone: string) => {
	if (phone.includes('@')) return phone.replace(/@c\.us$/, '@s.whatsapp.net');
	return `${phone.replace(/\D/g, '')}@s.whatsapp.net`;
};

export const sendText = async (jid: string, text: string) => {
	if (!sock || status !== 'connected') throw new Error('WhatsApp is not connected');
	await sock.sendMessage(jid, { text });
};

export const startWhatsApp = async (onText: (m: IncomingText) => Promise<void>, onConnected?: () => void) => {
	const { state, saveCreds, clear } = await useMongoAuthState();

	sock = makeWASocket({
		auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
		logger,
		browser: Browsers.macOS('Chrome'),
		markOnlineOnConnect: false,
		syncFullHistory: false,
	});

	sock.ev.on('creds.update', saveCreds);

	// Optional: link with an 8-character pairing code instead of scanning a QR.
	const pairingNumber = process.env.WHATSAPP_PAIRING_NUMBER?.replace(/\D/g, '');
	let pairingRequested = false;

	sock.ev.on('connection.update', async update => {
		const { connection, lastDisconnect, qr } = update;

		if (qr) {
			status = 'waiting_for_qr_scan';
			latestQr = qr;
			if (pairingNumber && !pairingRequested) {
				pairingRequested = true;
				const code = await sock!.requestPairingCode(pairingNumber);
				console.log(`\nPairing code for +${pairingNumber}: ${code}\nWhatsApp > Linked devices > Link a device > Link with phone number instead\n`);
			} else if (!pairingNumber) {
				console.log('\nScan this QR in WhatsApp > Linked devices > Link a device (also available at /qr):\n');
				console.log(await QRCode.toString(qr, { type: 'terminal', small: true }));
			}
		}

		if (connection === 'open') {
			status = 'connected';
			latestQr = undefined;
			console.log(`WhatsApp connected as ${sock!.user?.id}`);
			onConnected?.();
		}

		if (connection === 'close') {
			status = 'disconnected';
			const code = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
			if (code === DisconnectReason.connectionReplaced) {
				// Another instance (e.g. a newer deploy) took over this session; don't fight it.
				console.log('WhatsApp session was taken over by another instance. Not reconnecting.');
				return;
			}
			if (code === DisconnectReason.loggedOut) {
				console.log('WhatsApp session was logged out. Clearing it; scan a new QR to relink.');
				await clear();
			} else {
				console.log(`WhatsApp connection closed (code ${code}). Reconnecting...`);
			}
			setTimeout(() => startWhatsApp(onText, onConnected).catch(console.error), 3000);
		}
	});

	sock.ev.on('messages.upsert', async ({ messages, type }) => {
		if (type !== 'notify') return;
		for (const msg of messages) {
			const jid = msg.key.remoteJid;
			if (!jid || msg.key.fromMe || isJidGroup(jid) || isJidStatusBroadcast(jid) || jid.endsWith('@newsletter')) continue;
			const text = textOf(msg).trim();
			if (!text) continue;
			try {
				await sock!.readMessages([msg.key]);
				await onText({ chatJid: jid, phone: await resolvePhone(msg), text });
			} catch (err) {
				console.error('Failed to handle message', err);
			}
		}
	});
};
