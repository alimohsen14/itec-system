import { connectDB } from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import csvParser from "csv-parser";
import { Readable } from "stream";
import * as XLSX from "xlsx";
import { activateONTs, type ActivationData } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";

/**
 * POST /api/ont/activate
 * Handles activation file imports for ONT module
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "Activation file is required" },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    let activations: ActivationData[] = [];
    let rowCount = 0;

    // --- Process CSV File ---
    if (fileName.endsWith(".csv")) {
      console.log("[ONT Activation] Detected CSV format");
      const nodeStream = Readable.fromWeb(file.stream() as any);
      const parser = nodeStream.pipe(csvParser({ headers: false }));
      
      for await (const row of parser) {
        rowCount++;
        // Skip header if it contains "ONU Physical Address" (optional, logic handles it)
        
        // Serial: Column O (index 14)
        // Date: Column X (index 23)
        const sn = row[14];
        const dateStr = row[23];

        if (sn && dateStr) {
          const openingTime = new Date(dateStr);
          if (!isNaN(openingTime.getTime())) {
            activations.push({
              serial: String(sn).trim().toUpperCase(),
              openingTime
            });
          }
        }
      }
      console.log(`[ONT Activation] CSV Parsing Complete. Total Rows: ${rowCount}, Extracted: ${activations.length}`);
    } 
    // --- Process XLSX File ---
    else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
      console.log("[ONT Activation] Detected Excel format");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      rowCount = rows.length;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const sn = row[14]; // Column O
        const dateVal = row[23]; // Column X

        if (sn && dateVal) {
          let openingTime: Date;
          if (dateVal instanceof Date) {
            openingTime = dateVal;
          } else {
            openingTime = new Date(dateVal);
          }

          if (!isNaN(openingTime.getTime())) {
            activations.push({
              serial: String(sn).trim().toUpperCase(),
              openingTime
            });
          }
        }
      }
      console.log(`[ONT Activation] Excel Parsing Complete. Total Rows: ${rowCount}, Extracted: ${activations.length}`);
    } 
    else {
      return NextResponse.json(
        { success: false, error: "Unsupported file format. Please upload CSV or XLSX." },
        { status: 400 }
      );
    }

    if (activations.length === 0) {
      return NextResponse.json(
        { success: false, error: "No valid activation records found in file (Columns O & X)" },
        { status: 400 }
      );
    }

    // Use service for bulk activation
    const result = await activateONTs(activations);

    return NextResponse.json(result, { status: 200 });

  } catch (error: any) {
    console.error("[ONT Activation Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to process activation file" },
      { status: 500 }
    );
  }
}
