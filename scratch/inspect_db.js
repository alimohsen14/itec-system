const mongoose = require("mongoose");

const MONGODB_URI = "mongodb://alimohsen142003_db_user:kyabHUxnfNUMJk9g@ac-xypcscl-shard-00-00.q3tmbbk.mongodb.net:27017,ac-xypcscl-shard-00-01.q3tmbbk.mongodb.net:27017,ac-xypcscl-shard-00-02.q3tmbbk.mongodb.net:27017/itec-system?ssl=true&replicaSet=atlas-2hpf4a-shard-0&authSource=admin&appName=Cluster0";

// Define Schemas directly to avoid Next.js registry issues in node environment
const ontShipmentSchema = new mongoose.Schema({
  deliveryDate: Date,
  model: String,
  make: String,
  totalCount: Number,
}, { timestamps: true });

const ontSchema = new mongoose.Schema({
  serialNumber: String,
  shipmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ONTShipment",
  },
  activationDate: Date,
  warrantyExpiry: Date,
}, { timestamps: true });

const ONTShipment = mongoose.models.ONTShipment || mongoose.model("ONTShipment", ontShipmentSchema);
const ONT = mongoose.models.ONT || mongoose.model("ONT", ontSchema);

async function main() {
  console.log("Connecting to database...");
  await mongoose.connect(MONGODB_URI);
  console.log("Database connected successfully.");

  // Fetch some shipments to see if there are any
  const shipments = await ONTShipment.find().limit(5).lean();
  console.log(`\nFound ${shipments.length} shipments.`);
  
  for (const shipment of shipments) {
    console.log(`- Shipment ID: ${shipment._id}`);
    console.log(`  Model/Make: ${shipment.make} ${shipment.model}`);
    console.log(`  Delivery Date: ${shipment.deliveryDate}`);
  }

  if (shipments.length === 0) {
    console.log("No shipments found in database.");
    await mongoose.disconnect();
    return;
  }

  // Find some ONTs that have an activationDate
  console.log("\nSearching for ONTs with activationDate...");
  const activatedONTs = await ONT.find({ activationDate: { $ne: null } })
    .populate("shipmentId")
    .limit(10)
    .lean();

  console.log(`Found ${activatedONTs.length} activated ONTs:\n`);

  for (const ont of activatedONTs) {
    const shipment = ont.shipmentId;
    if (!shipment) {
      console.log(`ONT ${ont.serialNumber} has no linked shipment.`);
      continue;
    }

    const deliveryDate = shipment.deliveryDate;
    const defaultActivationDate = new Date(deliveryDate);
    defaultActivationDate.setMonth(defaultActivationDate.getMonth() + 4);

    const storedActivationDate = ont.activationDate;
    const storedWarrantyExpiry = ont.warrantyExpiry;

    console.log(`========================================`);
    console.log(`ONT Serial Number: ${ont.serialNumber}`);
    console.log(`Shipment Make/Model: ${shipment.make} ${shipment.model}`);
    console.log(`Shipment Delivery Date: ${deliveryDate.toISOString()}`);
    console.log(`Calculated Baseline (Delivery + 4 months): ${defaultActivationDate.toISOString()}`);
    console.log(`Final Stored Activation Date (Warranty Start): ${storedActivationDate ? storedActivationDate.toISOString() : "null"}`);
    console.log(`Final Stored Warranty Expiry: ${storedWarrantyExpiry ? storedWarrantyExpiry.toISOString() : "null"}`);
    
    // Evaluate math comparison
    if (storedActivationDate) {
      const isBeforeBaseline = storedActivationDate.getTime() < defaultActivationDate.getTime();
      const isExactlyBaseline = storedActivationDate.getTime() === defaultActivationDate.getTime();
      const isAfterBaseline = storedActivationDate.getTime() > defaultActivationDate.getTime();
      
      console.log(`Comparison Diagnostic:`);
      console.log(`- Stored date is BEFORE baseline: ${isBeforeBaseline}`);
      console.log(`- Stored date is EXACTLY baseline: ${isExactlyBaseline}`);
      console.log(`- Stored date is AFTER baseline: ${isAfterBaseline}`);
    }
  }

  await mongoose.disconnect();
  console.log("\nDisconnected from database.");
}

main().catch(err => {
  console.error("Error executing script:", err);
  mongoose.disconnect();
});
