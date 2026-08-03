import { connectDB } from "@/lib/mongodb";
import { searchONTsByWarrantyExpiry } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";
import { formatDateDisplay, parseDateValue } from "@/lib/dateUtils";

/**
 * GET /api/ont/warranty-search
 *
 * Read-only endpoint – returns matching ONTs whose warrantyExpiry
 * falls within the requested period.
 *
 * Query parameters:
 *   - Exact date:   ?date=YYYY-MM-DD
 *   - Month + year: ?month=1-12&year=YYYY
 *   - Full year:    ?year=YYYY
 *   - Optional:     ?shipmentId=<mongoId>
 *   - Optional:     ?limit=500 (capped at 500)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date");
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const shipmentIdParam = searchParams.get("shipmentId") ?? undefined;
  const limitParam = searchParams.get("limit");

  if (shipmentIdParam && !/^[0-9a-fA-F]{24}$/.test(shipmentIdParam)) {
    return NextResponse.json(
      { success: false, error: "Invalid shipmentId format. Expected a 24-character hex string." },
      { status: 400 }
    );
  }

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

  const year = yearParam ? parseInt(yearParam, 10) : undefined;
  if (yearParam && (isNaN(year!) || year! < 1900 || year! > 2100)) {
    return NextResponse.json(
      { success: false, error: "Invalid year. Must be a number between 1900 and 2100." },
      { status: 400 }
    );
  }

  const month = monthParam ? parseInt(monthParam, 10) : undefined;
  if (monthParam && (isNaN(month!) || month! < 1 || month! > 12)) {
    return NextResponse.json(
      { success: false, error: "Invalid month. Must be a number between 1 and 12." },
      { status: 400 }
    );
  }

  let filterMode: "exact" | "month" | "year";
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
  } else if (monthParam && yearParam) {
    filterMode = "month";
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    label = `${monthNames[month! - 1]} ${year}`;
  } else {
    filterMode = "year";
    label = String(year);
  }

  const limit = limitParam ? parseInt(limitParam, 10) : 500;

  try {
    await connectDB();

    const result = await searchONTsByWarrantyExpiry({
      date: dateParam ?? undefined,
      month,
      year,
      shipmentId: shipmentIdParam,
      limit: isNaN(limit) ? 500 : limit,
    });

    return NextResponse.json(
      {
        success: true,
        filter: filterMode,
        label,
        ...result,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Warranty Search API Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to search ONTs by warranty expiry",
      },
      { status: 500 }
    );
  }
}
