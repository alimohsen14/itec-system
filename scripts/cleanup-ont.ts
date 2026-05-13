import { connectDB } from "../lib/mongodb";
import { ONT } from "../lib/models/ONT";
import { ONTShipment } from "../lib/models/ONTShipment";
import mongoose from "mongoose";

async function cleanup() {
  try {
    console.log("Connecting to database...");
    await connectDB();
    
    console.log("Deleting all ONT documents...");
    const ontResult = await ONT.deleteMany({});
    console.log(`Deleted ${ontResult.deletedCount} ONTs.`);
    
    console.log("Deleting all ONTShipment documents...");
    const shipmentResult = await ONTShipment.deleteMany({});
    console.log(`Deleted ${shipmentResult.deletedCount} ONTShipments.`);
    
    console.log("Cleanup completed successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Cleanup failed:", error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

cleanup();
