import { connectDB } from "@/lib/mongodb";
import { NextRequest, NextResponse } from "next/server";
import csvParser from "csv-parser";
import { Readable } from "stream";
import * as XLSX from "xlsx";
import { parseISO, parse, isValid } from "date-fns";
import { activateONTs, type ActivationData } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // Max execution duration in seconds for serverless functions on Vercel

// --- Column Header Aliases and Standardized Normalization ---
const EXPECTED_SERIAL_HEADER = "onu physical address";
const EXPECTED_DATE_HEADER = "onu creation time";

const normalizeHeader = (header: string): string => {
  if (!header) return "";
  return String(header)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, "");
};

const isFixedTemplateHeader = (value: string, expected: string): boolean => {
  return normalizeHeader(value) === expected;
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

// parseActivationDate accepts Huawei export values and treats slash-separated dates
// as DD/MM/YYYY or DD/MM/YYYY HH:mm, not US-style MM/DD/YYYY. It also accepts
// ISO 8601 strings, JS Date objects, and Excel serial date numbers.
const parseActivationDate = (val: any): Date | null => {
  if (val === null || val === undefined) return null;

  const normalizeToLocalDate = (date: Date): Date =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (val instanceof Date) {
    if (!isValid(val)) return null;
    return normalizeToLocalDate(val);
  }

  const stringValue = typeof val === "string" ? val.trim() : "";
  if (typeof val === "number" || /^\d+(\.\d+)?$/.test(stringValue)) {
    const num = typeof val === "number" ? val : parseFloat(stringValue);
    if (Number.isFinite(num) && num >= 1 && num <= 2958465) {
      const utc = new Date((num - 25569) * 86400 * 1000);
      if (isValid(utc)) {
        return normalizeToLocalDate(new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()));
      }
    }
  }

  if (!stringValue) return null;

  const isoDate = parseISO(stringValue);
  if (isValid(isoDate)) {
    return normalizeToLocalDate(isoDate);
  }

  const slashFormats = ["d/M/yyyy H:mm", "d/M/yyyy HH:mm", "d/M/yyyy"];
  for (const formatStr of slashFormats) {
    const parsed = parse(stringValue, formatStr, new Date());
    if (isValid(parsed)) {
      return normalizeToLocalDate(parsed);
    }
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
    const parseErrors: Array<{ row: number; rawSerial: string; rawDate: any; reason: string }> = [];

    // --- Process CSV File ---
    if (fileName.endsWith(".csv")) {
      console.log(`[ONT Activation API] Processing CSV chunk: ${file.name}, size: ${file.size} bytes`);
      
      const nodeStream = Readable.fromWeb(file.stream() as any);
      const parser = nodeStream.pipe(csvParser({ headers: false }));

      let rowNumber = 0;
      let headerValidated = false;

      try {
        for await (const row of parser) {
          rowNumber++;
          const cells = Array.isArray(row) ? row : Object.values(row);

          if (rowNumber === 1) {
            const headerSerial = String(cells[0] || "").trim();
            const headerDate = String(cells[1] || "").trim();

            if (
              !isFixedTemplateHeader(headerSerial, EXPECTED_SERIAL_HEADER) ||
              !isFixedTemplateHeader(headerDate, EXPECTED_DATE_HEADER)
            ) {
              return NextResponse.json(
                {
                  success: false,
                  error: `CSV upload does not match the fixed template. Expected columns A/B to contain '${EXPECTED_SERIAL_HEADER}' and '${EXPECTED_DATE_HEADER}'.`
                },
                { status: 400 }
              );
            }

            headerValidated = true;
            continue;
          }

          if (!headerValidated) {
            return NextResponse.json(
              {
                success: false,
                error: "CSV upload missing the fixed template header row in columns A/B."
              },
              { status: 400 }
            );
          }

          const serial = normalizeSerial(cells[0]);
          const openingTime = parseActivationDate(cells[1]);

          if (!serial) {
            parseErrors.push({
              row: rowNumber,
              rawSerial: String(cells[0] || ""),
              rawDate: cells[1],
              reason: "Serial number missing or invalid"
            });
            continue;
          }

          if (!openingTime) {
            parseErrors.push({
              row: rowNumber,
              rawSerial: serial,
              rawDate: cells[1],
              reason: "Could not parse 'ONU Creation Time'. Expected DD/MM/YYYY, DD/MM/YYYY HH:mm, ISO 8601, Excel serial, or Date object."
            });
            continue;
          }

          activations.push({ serial, openingTime });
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

      rowCount = rowNumber;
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
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" }) as any[][];
      if (rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "Excel worksheet is empty." },
          { status: 400 }
        );
      }

      const headerRow = rows[0] || [];
      const headerSerial = String(headerRow[0] || "").trim();
      const headerDate = String(headerRow[1] || "").trim();

      if (
        !isFixedTemplateHeader(headerSerial, EXPECTED_SERIAL_HEADER) ||
        !isFixedTemplateHeader(headerDate, EXPECTED_DATE_HEADER)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Excel upload does not match the fixed template. Expected columns A/B to contain '${EXPECTED_SERIAL_HEADER}' and '${EXPECTED_DATE_HEADER}'.`
          },
          { status: 400 }
        );
      }

      rowCount = rows.length;

      for (let i = 1; i < rows.length; i++) {
        const rowNumber = i + 1;
        const row = rows[i] || [];
        const serial = normalizeSerial(row[0]);
        const openingTime = parseActivationDate(row[1]);

        if (!serial) {
          parseErrors.push({
            row: rowNumber,
            rawSerial: String(row[0] || ""),
            rawDate: row[1],
            reason: "Serial number missing or invalid"
          });
          continue;
        }

        if (!openingTime) {
          parseErrors.push({
            row: rowNumber,
            rawSerial: serial,
            rawDate: row[1],
            reason: "Could not parse 'ONU Creation Time'. Expected DD/MM/YYYY, DD/MM/YYYY HH:mm, ISO 8601, Excel serial, or Date object."
          });
          continue;
        }

        activations.push({ serial, openingTime });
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
        {
          success: false,
          error: "No valid records matched. Headers were detected but no rows contained both a valid serial and a parseable date.",
          parseErrors,
          totalRows: rowCount
        },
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
      parseErrors,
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
