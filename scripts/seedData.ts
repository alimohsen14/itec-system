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
import { Status, Disco, MeterModel, Batch } from "../lib/models";

const STATUSES = [
  "(تحديد الكل)",
  "Delivered (new)",
  "Delivered (repaired)",
  "Faulty & Irrepairable",
  "Spare (new)",
  "Spare (repaired)",
  "To be delivered",
];

const DISCOS = [
  "(تحديد الكل)",
  "GEDCO",
  "HEPCO",
  "JDECO",
  "NEDCO",
  "SELCO",
  "TDECO",
];

const MODELS = [
  "(تحديد الكل)",
  "i210 Single Phase - Prepaid",
  "i10 Single Phase - Standard (Postpaid)",
  "i310 Three Phase - Prepaid",
  "i10 Three Phase - Standard (Postpaid)",
  "IHM4000 DCU",
  "iT30 Three Phase CT - Prepaid",
  "Three Phase CT - Standard (Postpaid)",
];

const BATCHES = [
  "(تحديد الكل)",
  "(80/2024) JDECO PO",
  "(26/2024) NEDCO PO",
  "PENRA/ 1st Batch (MFG.2022)",
  "PENRA/ 2nd Batch (MFG.2023)",
  "PENRA/ Spare Batch (MFG.2024)",
];

async function seedData() {
  console.log("🚀 Starting data seed...");

  if (!process.env.MONGODB_URI) {
    console.error("❌ ERROR: MONGODB_URI is not defined in process.env.");
    console.log("💡 TIP: Try running with: npx tsx --env-file=.env.local scripts/seedData.ts");
    process.exit(1);
  }

  try {
    await connectDB();

    // 1. Seed Statuses
    console.log("\n--- Seeding Statuses ---");
    for (const s of STATUSES) {
      const name = s.toLowerCase();
      const existing = await Status.findOne({ name });
      if (existing) {
        console.log(`Skipped: ${s}`);
      } else {
        await Status.create({ name, label: s });
        console.log(`Created: ${s}`);
      }
    }

    // 2. Seed Discos
    console.log("\n--- Seeding Discos ---");
    const discoMap: Record<string, any> = {};
    for (const d of DISCOS) {
      const name = d.toLowerCase();
      let disco = await Disco.findOne({ name });
      if (disco) {
        console.log(`Skipped: ${d}`);
      } else {
        disco = await Disco.create({ name: d });
        console.log(`Created: ${d}`);
      }
      discoMap[name] = disco;
    }

    // 3. Seed Models
    console.log("\n--- Seeding Models ---");
    for (const m of MODELS) {
      const name = m.toLowerCase();
      const existing = await MeterModel.findOne({ name });
      if (existing) {
        console.log(`Skipped: ${m}`);
      } else {
        await MeterModel.create({ name, label: m });
        console.log(`Created: ${m}`);
      }
    }

    // 4. Seed Batches
    console.log("\n--- Seeding Batches ---");
    for (const b of BATCHES) {
      const existing = await Batch.findOne({ batchCode: b });
      if (existing) {
        console.log(`Skipped: ${b}`);
        continue;
      }

      const yearMatch = b.match(/\b(20\d{2})\b/);
      const mfgYear = yearMatch ? parseInt(yearMatch[1]) : 2024;

      let foundDisco = null;
      for (const discoName of DISCOS) {
        if (b.toUpperCase().includes(discoName.toUpperCase())) {
          foundDisco = discoMap[discoName.toLowerCase()];
          break;
        }
      }

      // If no valid disco is found from your exact list, it skips safely
      if (foundDisco) {
        await Batch.create({
          batchCode: b,
          discoId: foundDisco._id,
          mfgYear,
        });
        console.log(`Created: ${b}`);
      } else {
        console.log(`Skipped: ${b}`);
      }
    }

    console.log("\n✅ Seeding completed successfully!");
  } catch (error) {
    console.error("\n❌ Seeding failed with error:", error);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(0);
  }
}

seedData();
