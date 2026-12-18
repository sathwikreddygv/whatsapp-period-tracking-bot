import {
	BufferJSON,
	initAuthCreds,
	proto,
	type AuthenticationCreds,
	type AuthenticationState,
	type SignalDataTypeMap,
} from 'baileys';
import mongoose from '../db.js';

/**
 * Keeps the WhatsApp linked-device session in MongoDB instead of on disk,
 * so the bot stays logged in across restarts and redeploys on hosts without
 * a persistent filesystem.
 */
export const useMongoAuthState = async (collectionName = 'whatsapp_auth') => {
	const collection = mongoose.connection.collection<{ _id: string; value: string }>(collectionName);

	const read = async (id: string) => {
		const doc = await collection.findOne({ _id: id });
		return doc ? JSON.parse(doc.value, BufferJSON.reviver) : null;
	};
	const write = (id: string, data: unknown) =>
		collection.updateOne(
			{ _id: id },
			{ $set: { value: JSON.stringify(data, BufferJSON.replacer) } },
			{ upsert: true },
		);
	const remove = (id: string) => collection.deleteOne({ _id: id });

	const creds: AuthenticationCreds = (await read('creds')) || initAuthCreds();

	const state: AuthenticationState = {
		creds,
		keys: {
			get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
				const result: { [id: string]: SignalDataTypeMap[T] } = {};
				const docs = await collection.find({ _id: { $in: ids.map(id => `${type}-${id}`) } }).toArray();
				for (const doc of docs) {
					let value = JSON.parse(doc.value, BufferJSON.reviver);
					if (type === 'app-state-sync-key' && value) {
						value = proto.Message.AppStateSyncKeyData.fromObject(value);
					}
					result[doc._id.slice(type.length + 1)] = value;
				}
				return result;
			},
			set: async data => {
				const tasks: Promise<unknown>[] = [];
				for (const type in data) {
					const entries = data[type as keyof SignalDataTypeMap] || {};
					for (const id in entries) {
						const value = entries[id];
						tasks.push(value ? write(`${type}-${id}`, value) : remove(`${type}-${id}`));
					}
				}
				await Promise.all(tasks);
			},
			clear: async () => {
				await collection.deleteMany({});
			},
		},
	};

	return {
		state,
		saveCreds: () => write('creds', state.creds),
		clear: () => collection.deleteMany({}),
	};
};
