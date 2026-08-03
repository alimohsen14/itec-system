import { connectDB } from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import csvParser from "csv-parser";
import { Readable } from "stream";
import * as XLSX from "xlsx";
import { bulkCreateONTs } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { parseDateValue } from "@/lib/dateUtils";

// Allow larger payloads and longer execution time for file imports
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Max execution duration in seconds for serverless functions on Vercel

/**
 * POST /api/ont/import
 * Handles CSV/XLSX imports for ONT module
 */
export async function POST(request: NextRequest) {
  console.log("[ONT Import] ===== REQUEST RECEIVED =====");
  console.log("[ONT Import] URL:", request.url);
  console.log("[ONT Import] Method:", request.method);

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    console.log("[ONT Import] Auth passed, connecting to DB...");
    await connectDB();
    console.log("[ONT Import] DB connected");

    console.log("[ONT Import] Parsing FormData...");
    const formData = await request.formData();
    const file = formData.get("file") as File;
    const model = formData.get("model") as string;
    const make = formData.get("make") as string;
    const deliveryDateStr = formData.get("deliveryDate") as string;
    const existingShipmentId = formData.get("shipmentId") as string | null;

    console.log("[ONT Import] FormData parsed successfully");
    console.log("[ONT Import] File name:", file?.name);
    console.log("[ONT Import] File size:", file?.size, "bytes");
    console.log("[ONT Import] File type:", file?.type);
    console.log("[ONT Import] Model:", model);
    console.log("[ONT Import] Make:", make);
    console.log("[ONT Import] DeliveryDate:", deliveryDateStr);
    console.log("[ONT Import] Existing Shipment ID:", existingShipmentId || "none (new shipment)");

    if (!file || !model || !make || !deliveryDateStr) {
      return NextResponse.json(
        { success: false, error: "File, Model, Make, and Delivery Date are required" },
        { status: 400 }
      );
    }

    const deliveryDate = parseDateValue(deliveryDateStr);
    if (!deliveryDate) {
      return NextResponse.json(
        { success: false, error: "Delivery date is invalid" },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    
    console.log(`[ONT Import] Processing file: ${file.name}, type: ${file.type}, size: ${file.size} bytes`);
    
    let serials: string[] = [];
    let rowCount = 0;

    // --- Process CSV File ---
    if (fileName.endsWith(".csv")) {
      console.log("[ONT Import] Detected CSV format");
      const nodeStream = Readable.fromWeb(file.stream() as any);
      const parser = nodeStream.pipe(csvParser({ headers: false }));

      let detectedSerialIndex: number | null = null;
      let headerRowValues: string[] = [];

      for await (const row of parser) {
        rowCount++;
        const rowValues = Array.isArray(row) ? row : Object.values(row);
        const normalizedRowValues = rowValues.map((value: any) => value !== undefined && value !== null ? String(value).trim() : "");

        if (rowCount === 1) {
          headerRowValues = normalizedRowValues;
          console.log("[ONT Import] CSV First Row Values:", normalizedRowValues.slice(0, 60));
          const serialHeaderIndex = normalizedRowValues.findIndex((value: string) => /serial/i.test(value));
          detectedSerialIndex = serialHeaderIndex >= 0 ? serialHeaderIndex : null;
          console.log("[ONT Import] CSV Detected Serial Header Index:", detectedSerialIndex);
        }

        const snValue = detectedSerialIndex !== null && normalizedRowValues[detectedSerialIndex] !== undefined
          ? normalizedRowValues[detectedSerialIndex]
          : normalizedRowValues[33];

        const normalizedSn = snValue !== undefined && snValue !== null ? String(snValue).trim() : "";
        if (normalizedSn) {
          serials.push(normalizedSn);
        }

        if (serials.length <= 10 && normalizedSn) {
          console.log(`[ONT Import] CSV Row ${rowCount} Extracted Serial:`, normalizedSn);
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
      
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" }) as any[][];
      rowCount = rows.length;
      console.log(`[ONT Import] Excel Total Rows Found: ${rowCount}`);

      if (rowCount > 0) {
        console.log("[ONT Import] Excel First Row (Header?) Sample:", rows[0].slice(0, 60));
        if (rowCount > 1) {
          console.log("[ONT Import] Excel Second Row (Data?) Sample:", rows[1].slice(0, 60));
        }
      }

      let detectedSerialIndex: number | null = null;
      if (rows[0] && rows[0].length > 0) {
        const normalizedHeaderRow = rows[0].map((value: any) => value !== undefined && value !== null ? String(value).trim() : "");
        detectedSerialIndex = normalizedHeaderRow.findIndex((value: string) => /serial/i.test(value));
        console.log("[ONT Import] Excel Detected Serial Header Index:", detectedSerialIndex);
      }
      
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i] || [];
        const normalizedRow = row.map((value: any) => value !== undefined && value !== null ? String(value).trim() : "");
        const snValue = detectedSerialIndex !== null && normalizedRow[detectedSerialIndex] !== undefined
          ? normalizedRow[detectedSerialIndex]
          : normalizedRow[33];
        const normalizedSn = snValue !== undefined && snValue !== null ? String(snValue).trim() : "";

        if (normalizedSn) {
          serials.push(normalizedSn);
          if (serials.length <= 10) {
            console.log(`[ONT Import] Excel Row ${i + 1} Extracted Serial:`, normalizedSn);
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

    console.log(`[ONT Import] ===== CALLING SERVICE =====`);
    console.log(`[ONT Import] Final Extraction Count: ${serials.length}`);
    console.log(`[ONT Import] Calling bulkCreateONTs with ${serials.length} serials...`);

    // Use service for bulk creation (handles batching and duplicates)
    const result = await bulkCreateONTs({
      serials,
      model,
      make,
      deliveryDate,
      existingShipmentId: existingShipmentId || undefined
    });

    console.log("[ONT Import] ===== SERVICE COMPLETED =====");
    console.log("[ONT Import] Service result:", result);
    console.log(`[ONT Import] Import result - inserted: ${result.inserted}, skipped: ${result.skipped}, total: ${result.totalProcessed}`);

    return NextResponse.json(result, { status: 201 });

  } catch (error: any) {
    console.error("[ONT Import] ===== ERROR CAUGHT =====");
    console.error("[ONT Import] Error Type:", error?.constructor?.name);
    console.error("[ONT Import] Error Message:", error?.message);
    console.error("[ONT Import] Error Code:", error?.code);
    console.error("[ONT Import] Error Status:", error?.status);
    console.error("[ONT Import] Full Error Object:", error);
    if (error?.stack) {
      console.error("[ONT Import] Stack Trace:", error.stack);
    }
    
    // Return actual error message for debugging
    const errorMessage = error?.message || "Unknown error occurred during import";
    const statusCode = error?.status || 500;
    
    console.error("[ONT Import] Responding with status:", statusCode, "message:", errorMessage);
    
    return NextResponse.json(
      { 
        success: false, 
        error: errorMessage,
        // Temporarily include details for debugging
        details: {
          type: error?.constructor?.name,
          code: error?.code,
          fullError: process.env.NODE_ENV === 'development' ? error : undefined
        }
      },
      { status: statusCode }
    );
  }
}
