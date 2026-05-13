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
import { Batch } from "../lib/models";

const ALLOWED_BATCHES = [
  "(تحديد الكل)",
  "(80/2024) JDECO PO",
  "(26/2024) NEDCO PO",
  "PENRA/ 1st Batch (MFG.2022)",
  "PENRA/ 2nd Batch (MFG.2023)",
  "PENRA/ Spare Batch (MFG.2024)",
];

async function cleanupBatches() {
  console.log("🧹 Starting Batch cleanup...");

  if (!process.env.MONGODB_URI) {
    console.error("❌ ERROR: MONGODB_URI is not defined.");
    process.exit(1);
  }

  try {
    await connectDB();
    
    // Find batches that are NOT in the allowed list
    const batchesToDelete = await Batch.find({ batchCode: { $nin: ALLOWED_BATCHES } });
    
    if (batchesToDelete.length === 0) {
      console.log("✅ No extra batches found. The database is already clean.");
    } else {
      console.log(`Found ${batchesToDelete.length} extra batches to delete.`);
      for (const b of batchesToDelete) {
        console.log(`Deleting: ${b.batchCode}`);
        await Batch.findByIdAndDelete(b._id);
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

cleanupBatches();
