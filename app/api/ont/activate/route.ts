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
  "warranty start date",
  "onu creation time utc",
  "creation time utc",
  "activation time utc"
];

const normalizeHeader = (header: string): string => {
  if (!header) return "";
  return String(header)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, "");
};

/**
 * Normalise a raw cell value into a serial number string.
 * Accepts any value type (string, number, boolean, …), converts to string,
 * trims whitespace, and upper-cases. Returns null for empty / null inputs.
 */
const normalizeSerial = (val: any): string | null => {
  if (val === null || val === undefined) return null;
  const s = String(val)
    .trim()
    .toUpperCase()
    .replace(/^["']+|["']+$/g, ""); // Remove surrounding single or double quotes
  
  return s.length > 0 ? s : null;
};


const parseFlexibleDate = (val: any): Date | null => {
  if (!val) return null;

  // Helper: return midnight local time for a given Y/M(0-based)/D
  const midnight = (y: number, m: number, d: number): Date | null => {
    const dt = new Date(y, m, d);
    return isNaN(dt.getTime()) ? null : dt;
  };

  // 1. JS Date object — keep only the calendar date
  if (val instanceof Date) {
    if (isNaN(val.getTime())) {
      console.warn("[parseFlexibleDate] Invalid Date object received:", val);
      return null;
    }
    return midnight(val.getFullYear(), val.getMonth(), val.getDate());
  }

  // 2. Excel serial number (e.g. 44927 → 2023-01-01)
  //    Valid range: 1 (1900-01-01) … 2958465 (9999-12-31)
  if (typeof val === "number" || (typeof val === "string" && /^\d+(\.\d+)?$/.test(String(val).trim()))) {
    const num = typeof val === "number" ? val : parseFloat(val);
    if (Number.isFinite(num) && num >= 1 && num <= 2958465) {
      const utc = new Date((num - 25569) * 86400 * 1000);
      if (!isNaN(utc.getTime())) {
        return midnight(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
      }
    }
  }

  const str = String(val).trim();
  if (!str) return null;

  // 3. YYYY[-/]MM[-/]DD  — time portion (if any) is intentionally ignored
  //    Accepts: 2022-02-08  |  2022/02/08  |  2022-02-08 16:10:14  |  2022/02/08 16:10:14
  const isoMatch = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (isoMatch) {
    const d = midnight(+isoMatch[1], +isoMatch[2] - 1, +isoMatch[3]);
    if (d) return d;
  }

  // Nothing worked — log the original value so it appears in server logs
  console.warn("[parseFlexibleDate] Could not parse date value:", JSON.stringify(val));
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
      let headerRowIndex = -1;
      let lastScannedHeaders: string[] = []; // track last scanned row for diagnostics

      try {
        for await (const row of parser) {
          rowCount++;
          const cells = Array.isArray(row) ? row : Object.values(row);

          // Scan rows until headers are detected (limit to first 20 rows)
          if (!headersDetected) {
            if (rowCount > 20) {
              return NextResponse.json(
                {
                  success: false,
                  error: `No supported serial/date column was found. Detected headers: [${lastScannedHeaders.join(", ")}]`
                },
                { status: 400 }
              );
            }

            let tempSerialIndex = -1;
            let tempDateIndex = -1;
            const normalizedHeaders = [];

            for (let colIdx = 0; colIdx < cells.length; colIdx++) {
              const val = String(cells[colIdx] || "").trim();
              const normalized = normalizeHeader(val);
              normalizedHeaders.push(normalized);
              
              if (SERIAL_ALIASES.includes(normalized) && tempSerialIndex === -1) {
                tempSerialIndex = colIdx;
              }
              if (CREATION_DATE_ALIASES.includes(normalized) && tempDateIndex === -1) {
                tempDateIndex = colIdx;
              }
            }

            // Always update so the last scanned row is available for the error message
            lastScannedHeaders = normalizedHeaders.filter(h => h.length > 0);

            if (tempSerialIndex !== -1 && tempDateIndex !== -1) {
              serialIndex = tempSerialIndex;
              dateIndex = tempDateIndex;
              headerRowIndex = rowCount;
              headersDetected = true;
              
              console.log("[ONT Activation API CSV] DETECTED HEADER ROW INDEX:", headerRowIndex);
              console.log("[ONT Activation API CSV] RAW HEADER ROW:", cells);
              console.log("[ONT Activation API CSV] NORMALIZED HEADERS:", normalizedHeaders);
              console.log(`[ONT Activation API CSV] Dynamic Header Match - SERIAL COLUMN INDEX: ${serialIndex}, DATE COLUMN INDEX: ${dateIndex}`);
              
              continue; // Skip the header row itself
            }

            if (rowCount === 20) {
              return NextResponse.json(
                {
                  success: false,
                  error: `No supported serial/date column was found. Detected headers: [${lastScannedHeaders.join(", ")}]`
                },
                { status: 400 }
              );
            }

            continue; // Ignore rows above the detected header row
          }

          const serial = normalizeSerial(cells[serialIndex]);
          const dateStr = cells[dateIndex];
          const openingTime = parseFlexibleDate(dateStr);

          if (serial && openingTime) {
            activations.push({
              serial,
              openingTime
            });
          } else if (activations.length === 0 && rowCount <= headerRowIndex + 6) {
            console.warn(`[ONT Activation API CSV] Row ${rowCount}: skipped. Raw serial:`, JSON.stringify(cells[serialIndex]), "| Raw date:", JSON.stringify(cells[dateIndex]));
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
      let headerRowIndex = -1;

      // Scan up to the first 20 rows to detect headers
      const scanLimit = Math.min(20, rows.length);
      for (let i = 0; i < scanLimit; i++) {
        const headerRow = rows[i];
        if (!headerRow) continue;

        let tempSerialIndex = -1;
        let tempDateIndex = -1;
        const normalizedHeaders = [];

        for (let colIdx = 0; colIdx < headerRow.length; colIdx++) {
          const val = String(headerRow[colIdx] || "").trim();
          const normalized = normalizeHeader(val);
          normalizedHeaders.push(normalized);
          
          if (SERIAL_ALIASES.includes(normalized) && tempSerialIndex === -1) {
            tempSerialIndex = colIdx;
          }
          if (CREATION_DATE_ALIASES.includes(normalized) && tempDateIndex === -1) {
            tempDateIndex = colIdx;
          }
        }

        if (tempSerialIndex !== -1 && tempDateIndex !== -1) {
          serialIndex = tempSerialIndex;
          dateIndex = tempDateIndex;
          headerRowIndex = i;
          
          console.log("[ONT Activation API Excel] DETECTED HEADER ROW INDEX:", headerRowIndex);
          console.log("[ONT Activation API Excel] RAW HEADER ROW:", headerRow);
          console.log("[ONT Activation API Excel] NORMALIZED HEADERS:", normalizedHeaders);
          console.log(`[ONT Activation API Excel] Dynamic Header Match - SERIAL COLUMN INDEX: ${serialIndex}, DATE COLUMN INDEX: ${dateIndex}`);
          break;
        }
      }

      if (serialIndex === -1 || dateIndex === -1) {
        // Collect the headers that were actually seen across the scanned rows for diagnostics
        const scannedLimit = Math.min(20, rows.length);
        const seenHeaders: string[] = [];
        for (let i = 0; i < scannedLimit; i++) {
          const headerRow = rows[i];
          if (!headerRow) continue;
          for (const cell of headerRow) {
            const n = normalizeHeader(String(cell || ""));
            if (n.length > 0) seenHeaders.push(n);
          }
        }
        return NextResponse.json(
          {
            success: false,
            error: `No supported serial/date column was found. Detected headers: [${[...new Set(seenHeaders)].join(", ")}]`
          },
          { status: 400 }
        );
      }

      // Start from headerRowIndex + 1 to skip header row and any rows above it
      for (let i = headerRowIndex + 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const serial = normalizeSerial(row[serialIndex]);
        const dateStr = row[dateIndex];
        const openingTime = parseFlexibleDate(dateStr);

        if (serial && openingTime) {
          activations.push({
            serial,
            openingTime
          });
        } else if (activations.length === 0 && i <= headerRowIndex + 5) {
          console.warn(`[ONT Activation API Excel] Row ${i}: skipped. Raw serial:`, JSON.stringify(row[serialIndex]), "| Raw date:", JSON.stringify(row[dateIndex]));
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
        { success: false, error: "No valid records matched. Headers were detected but no rows contained both a valid serial and a parseable date." },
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
