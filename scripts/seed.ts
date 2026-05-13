import { connectDB } from "../lib/mongodb";
import { seedUsers } from "../lib/services/authService";
import mongoose from "mongoose";

async function runSeed() {
  console.log("Starting seed process...");
  
  try {
    await connectDB();
    console.log("Connected to MongoDB.");

    const count = await seedUsers();
    console.log(`Seed completed. Created ${count} new users.`);

  } catch (error) {
    console.error("Error during seeding:", error);
  } finally {
    // Gracefully close connection so the script exits
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      console.log("Disconnected from MongoDB.");
    }
    process.exit(0);
  }
}

// Execute the seed function
runSeed();
