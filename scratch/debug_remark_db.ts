import { connectDB } from "../lib/mongodb";
import { Meter } from "../lib/models/Meter";

async function debugDB() {
  await connectDB();
  console.log("Checking first 3 meters in DB...");
  const meters = await Meter.find().limit(3);
  meters.forEach(m => {
    console.log(`Serial: ${m.serialNumber}, ID: ${m._id}, Remark: "${m.remark}"`);
  });

  if (meters.length > 0) {
    const testId = meters[0]._id;
    console.log(`\nTesting update on ID: ${testId}...`);
    const updated = await Meter.findByIdAndUpdate(testId, { remark: "Test Remark " + new Date().toLocaleTimeString() }, { new: true });
    console.log(`Update result - Serial: ${updated.serialNumber}, New Remark: "${updated.remark}"`);
    
    const check = await Meter.findById(testId);
    console.log(`Final DB check: "${check.remark}"`);
  }
  process.exit(0);
}

debugDB();
