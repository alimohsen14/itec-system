import mongoose from "mongoose";
import fs from "fs";
import path from "path";

// --- Load .env.local manually for standalone script execution ---
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf8");
  envContent.split("\n").forEach((line) => {
    const [key, ...valueParts] = line.split("=");
    if (key && valueParts.length > 0) {
      const value = valueParts.join("=").trim().replace(/^["']|["']$/g, "");
      process.env[key.trim()] = value;
    }
  });
}

import { connectDB } from "../lib/mongodb";
import { Status } from "../lib/models";

const ALLOWED_STATUSES = [
  "(تحديد الكل)",
  "Delivered (new)",
  "Delivered (repaired)",
  "Faulty & Irrepairable",
  "Spare (new)",
  "Spare (repaired)",
  "To be delivered",
];

async function cleanupStatuses() {
  console.log("🧹 Starting Status cleanup...");

  if (!process.env.MONGODB_URI) {
    console.error("❌ ERROR: MONGODB_URI is not defined.");
    process.exit(1);
  }

  try {
    await connectDB();
    
    // Convert to lowercase to match the DB format
    const allowedNames = ALLOWED_STATUSES.map(s => s.toLowerCase());
    
    // Find statuses that are NOT in the allowed list
    const statusesToDelete = await Status.find({ name: { $nin: allowedNames } });
    
    if (statusesToDelete.length === 0) {
      console.log("✅ No extra statuses found. The database is already clean.");
    } else {
      console.log(`Found ${statusesToDelete.length} extra statuses to delete.`);
      for (const s of statusesToDelete) {
        console.log(`Deleting: ${s.name} (${s.label})`);
        await Status.findByIdAndDelete(s._id);
      }
      console.log("🗑️ Cleanup completed successfully.");
    }

  } catch (error) {
    console.error("❌ Cleanup failed:", error);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(0);
  }
}

cleanupStatuses();
