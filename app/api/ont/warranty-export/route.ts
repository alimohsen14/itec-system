import { connectDB } from "@/lib/mongodb";
import { getWarrantyExpiryExportRows } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const beforeParam = searchParams.get("before");
  const modelParam = searchParams.get("model") ?? undefined;
  const shipmentIdParam = searchParams.get("shipmentId") ?? undefined;

  if (shipmentIdParam && !/^[0-9a-fA-F]{24}$/.test(shipmentIdParam)) {
    return NextResponse.json(
      { success: false, error: "Invalid shipmentId format. Expected a 24-character hex string." },
      { status: 400 }
    );
  }

  if (!monthParam && !yearParam) {
    return NextResponse.json(
      { success: false, error: 'Missing query parameters. Provide month + year or year.' },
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

  const before = beforeParam === "1" || beforeParam === "true";

  try {
    await connectDB();

    const rows = await getWarrantyExpiryExportRows({
      month,
      year,
      before,
      shipmentId: shipmentIdParam,
      model: modelParam,
    });

    return NextResponse.json({ success: true, rows, count: rows.length }, { status: 200 });
  } catch (error) {
    console.error("[Warranty Export API Error]:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to export warranty rows" },
      { status: 500 }
    );
  }
}
