import { connectDB } from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import csvParser from "csv-parser";
import { Readable } from "stream";
import * as XLSX from "xlsx";
import { activateONTs, type ActivationData } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // Max execution duration in seconds for serverless functions on Vercel

// --- Column Header Aliases and Standardized Normalization ---
const SERIAL_ALIASES = [
  "onu physical address",
  "physical address",
  "onu address",
  "serial number",
  "serial",
  "onu sn",
  "sn",
  "gpon sn",
  "onu physical",
  "physical"
];

const CREATION_DATE_ALIASES = [
  "onu creation time",
  "creation time",
  "opening time",
  "activation time",
  "activation date",
  "warranty start time",
  "warranty start date"
];

const normalizeHeader = (header: string): string => {
  if (!header) return "";
  return String(header)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, "");
};

const parseFlexibleDate = (val: any): Date | null => {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  
  const str = String(val).trim();
  if (!str) return null;
  
  // Try standard parse
  const dStandard = new Date(str);
  
  // Explicitly check for DD/MM/YYYY or DD-MM-YYYY format to prevent month/day swap bugs
  const ddMMyyyyRegex = /^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
  const match = str.match(ddMMyyyyRegex);
  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1; // 0-indexed month
    const year = parseInt(match[3], 10);
    
    const hour = match[4] ? parseInt(match[4], 10) : 0;
    const minute = match[5] ? parseInt(match[5], 10) : 0;
    const second = match[6] ? parseInt(match[6], 10) : 0;
    
    const date = new Date(year, month, day, hour, minute, second);
    if (!isNaN(date.getTime())) {
      return date;
    }
  }
  
  if (!isNaN(dStandard.getTime())) {
    return dStandard;
  }
  
  return null;
};

/**
 * POST /api/ont/activate
 * Handles activation file imports for ONT module with production-grade stability.
 * Expects a multipart/form-data request containing a "file" field.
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
      console.log(`[ONT Activation API] Processing CSV chunk: ${file.name}, size: ${file.size} bytes`);
      
      const nodeStream = Readable.fromWeb(file.stream() as any);
      const parser = nodeStream.pipe(csvParser({ headers: false }));

      let serialIndex = -1;
      let dateIndex = -1;
      let headersDetected = false;

      try {
        for await (const row of parser) {
          rowCount++;
          const cells = Array.isArray(row) ? row : Object.values(row);

          // If headers are not parsed yet, scan first row as the header row
          if (!headersDetected) {
            for (let colIdx = 0; colIdx < cells.length; colIdx++) {
              const val = String(cells[colIdx] || "").trim();
              const normalized = normalizeHeader(val);
              
              if (SERIAL_ALIASES.includes(normalized) && serialIndex === -1) {
                serialIndex = colIdx;
              }
              if (CREATION_DATE_ALIASES.includes(normalized) && dateIndex === -1) {
                dateIndex = colIdx;
              }
            }

            console.log(`[ONT Activation API CSV] Dynamic Header Match - Serial Index: ${serialIndex}, Date Index: ${dateIndex}`);

            // Fallback default index rules if headers are not detected
            if (serialIndex === -1) {
              console.warn("[ONT Activation API CSV] Serial column not detected. Falling back to default index 14.");
              serialIndex = 14;
            }
            if (dateIndex === -1) {
              console.warn("[ONT Activation API CSV] Date column not detected. Falling back to default index 23.");
              dateIndex = 23;
            }

            headersDetected = true;
            continue; // Skip the header row from being processed as an activation record
          }

          const sn = cells[serialIndex];
          const dateStr = cells[dateIndex];

          if (sn && dateStr) {
            const openingTime = parseFlexibleDate(dateStr);
            if (openingTime) {
              activations.push({
                serial: String(sn).trim().toUpperCase(),
                openingTime
              });
            }
          }
        }
      } catch (streamError: any) {
        console.error("[ONT Activation API] CSV Stream Parsing Error:", streamError);
        return NextResponse.json(
          { 
            success: false, 
            error: `Malformed CSV stream data: ${streamError.message || "parsing failed"}` 
          },
          { status: 400 }
        );
      }

      console.log(`[ONT Activation API] CSV Parsing Complete. Total Rows: ${rowCount}, Valid Activations: ${activations.length}`);
    } 
    // --- Process XLSX / XLS File ---
    else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
      console.log(`[ONT Activation API] Processing Excel: ${file.name}, size: ${file.size} bytes`);
      
      let buffer: ArrayBuffer;
      try {
        buffer = await file.arrayBuffer();
      } catch (bufferError: any) {
        return NextResponse.json(
          { success: false, error: "Failed to read file buffer" },
          { status: 400 }
        );
      }

      let workbook;
      try {
        workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
      } catch (excelError: any) {
        return NextResponse.json(
          { success: false, error: `Failed to parse Excel workbook: ${excelError.message}` },
          { status: 400 }
        );
      }

      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        return NextResponse.json(
          { success: false, error: "Excel file contains no worksheets" },
          { status: 400 }
        );
      }

      const worksheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      rowCount = rows.length;

      let serialIndex = -1;
      let dateIndex = -1;

      // Scan header row (index 0) dynamically for column matches
      if (rows.length > 0) {
        const headerRow = rows[0];
        for (let colIdx = 0; colIdx < headerRow.length; colIdx++) {
          const val = String(headerRow[colIdx] || "").trim();
          const normalized = normalizeHeader(val);
          
          if (SERIAL_ALIASES.includes(normalized) && serialIndex === -1) {
            serialIndex = colIdx;
          }
          if (CREATION_DATE_ALIASES.includes(normalized) && dateIndex === -1) {
            dateIndex = colIdx;
          }
        }
      }

      console.log(`[ONT Activation API Excel] Dynamic Header Match - Serial Index: ${serialIndex}, Date Index: ${dateIndex}`);

      // Fallback default index rules if headers not matched
      if (serialIndex === -1) serialIndex = 14;
      if (dateIndex === -1) dateIndex = 23;

      // Start from 1 to skip header row
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const sn = row[serialIndex];
        const dateVal = row[dateIndex];

        if (sn && dateVal) {
          const openingTime = parseFlexibleDate(dateVal);
          if (openingTime) {
            activations.push({
              serial: String(sn).trim().toUpperCase(),
              openingTime
            });
          }
        }
      }
      console.log(`[ONT Activation API] Excel Parsing Complete. Total Rows: ${rowCount}, Valid Activations: ${activations.length}`);
    } 
    else {
      return NextResponse.json(
        { success: false, error: "Unsupported file format. Please upload CSV or XLSX/XLS." },
        { status: 400 }
      );
    }

    if (activations.length === 0) {
      return NextResponse.json(
        { success: false, error: "No valid warranty start records found in file. Ensure headers for Serial Number and ONU Creation Time are present." },
        { status: 400 }
      );
    }

    // Call service for bulk activation update
    const result = await activateONTs(activations);

    return NextResponse.json({
      success: true,
      totalFound: result.totalFound,
      updated: result.updated,
      skipped: result.skipped,
      message: `Successfully processed warranty start file: ${result.updated} updated, ${result.skipped} skipped.`
    }, { status: 200 });

  } catch (error: any) {
    console.error("[ONT Activation Route Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "An unexpected error occurred during warranty start file processing" },
      { status: 500 }
    );
  }
}
