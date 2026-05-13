import { connectDB } from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import csvParser from "csv-parser";
import { Readable } from "stream";
import * as XLSX from "xlsx";
import { bulkCreateONTs } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";

/**
 * POST /api/ont/import
 * Handles CSV/XLSX imports for ONT module
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const model = formData.get("model") as string;
    const make = formData.get("make") as string;
    const deliveryDateStr = formData.get("deliveryDate") as string;

    if (!file || !model || !make || !deliveryDateStr) {
      return NextResponse.json(
        { success: false, error: "File, Model, Make, and Delivery Date are required" },
        { status: 400 }
      );
    }

    const deliveryDate = new Date(deliveryDateStr);
    const fileName = file.name.toLowerCase();
    
    console.log(`[ONT Import] Processing file: ${file.name}, type: ${file.type}, size: ${file.size} bytes`);
    
    let serials: string[] = [];
    let rowCount = 0;

    // --- Process CSV File ---
    if (fileName.endsWith(".csv")) {
      console.log("[ONT Import] Detected CSV format");
      const nodeStream = Readable.fromWeb(file.stream() as any);
      // We don't use headers because we need "Column AH" (index based)
      const parser = nodeStream.pipe(csvParser({ headers: false }));
      
      for await (const row of parser) {
        rowCount++;
        // Log first row to see structure
        if (rowCount === 1) {
          console.log("[ONT Import] CSV First Row Keys:", Object.keys(row));
          console.log("[ONT Import] CSV First Row Values:", Object.values(row).slice(0, 40));
          console.log("[ONT Import] CSV First Row AH (index 33):", row[33]);
        }
        
        // AH is column 34 (index 33)
        const sn = row[33]; 
        if (sn && String(sn).trim()) {
          serials.push(String(sn).trim());
        }

        if (serials.length <= 10 && sn) {
          console.log(`[ONT Import] CSV Row ${rowCount} Extracted Serial:`, sn);
        }
      }
      console.log(`[ONT Import] CSV Parsing Complete. Total Rows: ${rowCount}, Extracted Serials: ${serials.length}`);
    } 
    // --- Process XLSX File ---
    else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
      console.log("[ONT Import] Detected Excel format");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      // Convert to json with header: 1 to get array of arrays (index based)
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      rowCount = rows.length;
      console.log(`[ONT Import] Excel Total Rows Found: ${rowCount}`);

      if (rowCount > 0) {
        console.log("[ONT Import] Excel First Row (Header?) Sample:", rows[0].slice(0, 40));
        if (rowCount > 1) {
          console.log("[ONT Import] Excel Second Row (Data?) Sample:", rows[1].slice(0, 40));
        }
      }
      
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const sn = row[33]; // AH is index 33
        if (sn && String(sn).trim()) {
          serials.push(String(sn).trim());
          if (serials.length <= 10) {
            console.log(`[ONT Import] Excel Row ${i + 1} Extracted Serial:`, sn);
          }
        }
      }
      console.log(`[ONT Import] Excel Parsing Complete. Extracted Serials: ${serials.length}`);
    } 
    else {
      return NextResponse.json(
        { success: false, error: "Unsupported file format. Please upload CSV or XLSX." },
        { status: 400 }
      );
    }

    if (serials.length === 0) {
      console.error("[ONT Import] No serials extracted from Column AH!");
      console.log("[ONT Import] Total Rows Processed:", rowCount);
      return NextResponse.json(
        { success: false, error: "No serial numbers found in Column AH" },
        { status: 400 }
      );
    }

    console.log(`[ONT Import] Final Extraction Count: ${serials.length}. Calling service...`);

    // Use service for bulk creation (handles batching and duplicates)
    const result = await bulkCreateONTs({
      serials,
      model,
      make,
      deliveryDate
    });

    console.log("[ONT Import] Service result:", result);

    return NextResponse.json(result, { status: 201 });

  } catch (error: any) {
    console.error("[ONT Import Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to import ONTs" },
      { status: 500 }
    );
  }
}
