import mongoose from 'mongoose';
import 'dotenv/config';

export const connectDB = async () => {
	const mongoURI = process.env.MONGODB_URL;
	if (!mongoURI) throw new Error('MONGODB_URL is not set');
	await mongoose.connect(mongoURI);
	console.log('Connected to MongoDB');
};

export default mongoose;
