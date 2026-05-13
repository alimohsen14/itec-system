import { connectDB } from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import csvParser from "csv-parser";
import { Readable } from "stream";
import { Meter } from "@/lib/models/Meter";

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const modelId = formData.get("modelId") as string;
    const statusId = formData.get("statusId") as string;
    const discoId = formData.get("discoId") as string;
    const batchId = formData.get("batchId") as string;
    const formWarrantyStart = formData.get("warrantyStart") as string;
    const formWarrantyExpiry = formData.get("warrantyExpiry") as string;

    if (!file) {
      return NextResponse.json({ success: false, error: "File is required" }, { status: 400 });
    }

    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith(".csv")) {
      return NextResponse.json({ success: false, error: "Only CSV files are supported for import" }, { status: 400 });
    }

    const ids = { modelId, statusId, discoId, batchId };
    for (const [key, value] of Object.entries(ids)) {
      if (value && !Types.ObjectId.isValid(value)) {
        return NextResponse.json({ success: false, error: `Invalid fallback ${key}` }, { status: 400 });
      }
    }

    const warrantyStart = formWarrantyStart ? new Date(formWarrantyStart) : undefined;
    const warrantyExpiry = formWarrantyExpiry ? new Date(formWarrantyExpiry) : undefined;

    // Convert Web stream to Node stream for csv-parser
    const nodeStream = Readable.fromWeb(file.stream() as any);
    const parser = nodeStream.pipe(csvParser());

    let insertedCount = 0;
    let skippedCount = 0;
    let batch: any[] = [];
    const BATCH_SIZE = 1000;

    const processBatch = async () => {
      if (batch.length === 0) return;
      try {
        const res = await Meter.insertMany(batch, { ordered: false });
        insertedCount += res.length;
      } catch (err: any) {
        if (err.insertedDocs) {
          insertedCount += err.insertedDocs.length;
          skippedCount += (batch.length - err.insertedDocs.length);
        } else {
          // Fallback if insertedDocs isn't available
          skippedCount += batch.length;
        }
      }
      batch = []; // Clear array
    };

    for await (const row of parser) {
      const keys = Object.keys(row);
      const snKey = keys.find(k => k.toLowerCase().trim() === "serialnumber" || k.toLowerCase().trim().includes("serial") || k.toLowerCase().trim() === "sn");
      
      if (!snKey || !row[snKey] || !String(row[snKey]).trim()) {
        skippedCount++;
        continue;
      }

      const serialNumber = String(row[snKey]).trim();

      const meterDoc: any = {
        serialNumber,
      };

      if (modelId) meterDoc.modelId = new Types.ObjectId(modelId);
      if (statusId) meterDoc.statusId = new Types.ObjectId(statusId);
      if (discoId) meterDoc.discoId = new Types.ObjectId(discoId);
      if (batchId) meterDoc.batchId = new Types.ObjectId(batchId);
      if (warrantyStart) meterDoc.warrantyStart = warrantyStart;
      if (warrantyExpiry) meterDoc.warrantyExpiry = warrantyExpiry;

      batch.push(meterDoc);

      if (batch.length >= BATCH_SIZE) {
        await processBatch();
      }
    }

    // Process any remaining records
    if (batch.length > 0) {
      await processBatch();
    }

    return NextResponse.json({
      success: true,
      insertedCount,
      skippedCount,
      message: `Import completed: ${insertedCount} inserted, ${skippedCount} skipped`
    }, { status: 201 });

  } catch (error: any) {
    console.error("[Meter Import Error]:", error);
    return NextResponse.json({ success: false, error: error.message || "Failed to import meters" }, { status: 500 });
  }
}
