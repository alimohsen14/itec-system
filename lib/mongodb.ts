import mongoose from "mongoose";

export async function connectDB() {
  const MONGODB_URI = process.env.MONGODB_URI || "";

  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  if (mongoose.connection.readyState >= 1) {
    console.log("[MongoDB] Already connected (readyState: 1)");
    return;
  }

  try {
    console.log("[MongoDB] Attempting connection...");
    const connection = await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("[MongoDB] ✓ Connected successfully");
    return connection;
  } catch (error) {
    console.error("[MongoDB] Connection failed:", error);
    throw error;
  }
}