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
import { Disco } from "../lib/models";

const ALLOWED_DISCOS = [
  "(تحديد الكل)",
  "GEDCO",
  "HEPCO",
  "JDECO",
  "NEDCO",
  "SELCO",
  "TDECO",
];

async function cleanupDiscos() {
  console.log("🧹 Starting Disco cleanup...");

  if (!process.env.MONGODB_URI) {
    console.error("❌ ERROR: MONGODB_URI is not defined.");
    process.exit(1);
  }

  try {
    await connectDB();
    
    // Convert to lowercase to match the DB format
    const allowedNames = ALLOWED_DISCOS.map(d => d.toLowerCase());
    
    // Find discos that are NOT in the allowed list
    const discosToDelete = await Disco.find({ name: { $nin: allowedNames } });
    
    if (discosToDelete.length === 0) {
      console.log("✅ No extra discos found. The database is already clean.");
    } else {
      console.log(`Found ${discosToDelete.length} extra discos to delete.`);
      for (const d of discosToDelete) {
        console.log(`Deleting: ${d.name}`);
        await Disco.findByIdAndDelete(d._id);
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

cleanupDiscos();
