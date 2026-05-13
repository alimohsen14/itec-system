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
import { MeterModel } from "../lib/models";

const ALLOWED_MODELS = [
  "(تحديد الكل)",
  "i210 Single Phase - Prepaid",
  "i10 Single Phase - Standard (Postpaid)",
  "i310 Three Phase - Prepaid",
  "i10 Three Phase - Standard (Postpaid)",
  "IHM4000 DCU",
  "iT30 Three Phase CT - Prepaid",
  "Three Phase CT - Standard (Postpaid)",
];

async function cleanupModels() {
  console.log("🧹 Starting Model cleanup...");

  if (!process.env.MONGODB_URI) {
    console.error("❌ ERROR: MONGODB_URI is not defined.");
    process.exit(1);
  }

  try {
    await connectDB();
    
    // Convert to lowercase to match the DB format
    const allowedNames = ALLOWED_MODELS.map(m => m.toLowerCase());
    
    // Find models that are NOT in the allowed list
    const modelsToDelete = await MeterModel.find({ name: { $nin: allowedNames } });
    
    if (modelsToDelete.length === 0) {
      console.log("✅ No extra models found. The database is already clean.");
    } else {
      console.log(`Found ${modelsToDelete.length} extra models to delete.`);
      for (const m of modelsToDelete) {
        console.log(`Deleting: ${m.name}`);
        await MeterModel.findByIdAndDelete(m._id);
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

cleanupModels();
