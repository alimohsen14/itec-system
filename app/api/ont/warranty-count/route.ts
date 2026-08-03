import { connectDB } from "@/lib/mongodb";
import { getWarrantyExpiryReport } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";
import { formatDateDisplay, parseDateValue } from "@/lib/dateUtils";

/**
 * GET /api/ont/warranty-count
 *
 * Read-only endpoint – returns a count of ONTs whose warrantyExpiry
 * falls within the requested period. No data is fetched or mutated.
 *
 * Query parameter combinations (exactly one date/period param is required):
 *   - Exact date:   ?date=YYYY-MM-DD
 *   - Month + year: ?month=1-12&year=YYYY
 *   - Full year:    ?year=YYYY
 *
 * Optional scope filter:
 *   - ?shipmentId=<mongoId>  – limits the count to one shipment only
 *                             (omit for a global count across all ONTs)
 *
 * Response:
 *   { success: true, count: number, filter: "exact"|"month"|"year", label: string }
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date");
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const beforeParam = searchParams.get("before");
  const shipmentIdParam = searchParams.get("shipmentId") ?? undefined;

  // Validate shipmentId format when present (MongoDB ObjectId = 24 hex chars)
  if (shipmentIdParam && !/^[0-9a-fA-F]{24}$/.test(shipmentIdParam)) {
    return NextResponse.json(
      { success: false, error: "Invalid shipmentId format. Expected a 24-character hex string." },
      { status: 400 }
    );
  }

  const before = beforeParam === "1" || beforeParam === "true";

  // Validate: at least one param must be supplied
  if (!dateParam && !monthParam && !yearParam) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Missing query parameters. Provide one of: "date" (YYYY-MM-DD), "month" + "year", or "year".',
      },
      { status: 400 }
    );
  }

  // Validate year when present
  const year = yearParam ? parseInt(yearParam, 10) : undefined;
  if (yearParam && (isNaN(year!) || year! < 1900 || year! > 2100)) {
    return NextResponse.json(
      { success: false, error: "Invalid year. Must be a number between 1900 and 2100." },
      { status: 400 }
    );
  }

  // Validate month when present
  const month = monthParam ? parseInt(monthParam, 10) : undefined;
  if (monthParam && (isNaN(month!) || month! < 1 || month! > 12)) {
    return NextResponse.json(
      { success: false, error: "Invalid month. Must be a number between 1 and 12." },
      { status: 400 }
    );
  }

  // Determine filter mode and build a human-readable label
  let filterMode: "exact" | "month" | "year" | "before";
  let label: string;

  if (dateParam) {
    const parsedDate = parseDateValue(dateParam);
    if (!parsedDate) {
      return NextResponse.json(
        { success: false, error: 'Invalid date format. Expected "DD/MM/YYYY" or "YYYY-MM-DD".' },
        { status: 400 }
      );
    }
    filterMode = "exact";
    label = formatDateDisplay(parsedDate);
  } else if (before && monthParam && yearParam) {
    filterMode = "before";
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    label = `Before ${monthNames[month! - 1]} ${year}`;
  } else if (monthParam && yearParam) {
    filterMode = "month";
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    label = `${monthNames[month! - 1]} ${year}`;
  } else {
    // year only
    filterMode = "year";
    label = String(year);
  }

  try {
    await connectDB();

    const report = await getWarrantyExpiryReport({
      date: dateParam ?? undefined,
      month,
      year,
      shipmentId: shipmentIdParam,
      before,
    });

    return NextResponse.json(
      { success: true, count: report.count, breakdown: report.breakdown, filter: filterMode, label },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Warranty Count API Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to count ONTs by warranty expiry",
      },
      { status: 500 }
    );
  }
}
