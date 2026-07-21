import { connectDB } from "@/lib/mongodb";
import { getONTsByShipment } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/ont
 * Get ONTs belonging to a specific shipment
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const shipmentId = searchParams.get("shipmentId");
    
    if (!shipmentId) {
      return NextResponse.json(
        { success: false, error: "shipmentId is required" },
        { status: 400 }
      );
    }

    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");
    const search = searchParams.get("search") || undefined;
    const createdDateFrom = searchParams.get("createdDateFrom") || undefined;
    const createdDateTo = searchParams.get("createdDateTo") || undefined;
    const warrantyExpiryFrom = searchParams.get("warrantyExpiryFrom") || undefined;
    const warrantyExpiryTo = searchParams.get("warrantyExpiryTo") || undefined;
    const warrantyStatus = searchParams.get("warrantyStatus") || undefined;

    const result = await getONTsByShipment(shipmentId, {
      page,
      limit,
      search,
      createdDateFrom,
      createdDateTo,
      warrantyExpiryFrom,
      warrantyExpiryTo,
      warrantyStatus,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[ONT GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch ONTs",
      },
      { status: 500 }
    );
  }
}
