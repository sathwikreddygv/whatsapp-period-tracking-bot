import mongoose from '../db.js';

const dataSchema = new mongoose.Schema({
	// Phone number in international format without "+" (e.g. "919876543210").
	// Falls back to a "<id>@lid" JID when WhatsApp hides the number.
	phone: { required: true, type: String },
	date: { required: false, type: Date },
	lastReminderAt: { required: false, type: Date },
});

// Collection name stays "datas" so existing records keep working.
export default mongoose.model('Data', dataSchema);
