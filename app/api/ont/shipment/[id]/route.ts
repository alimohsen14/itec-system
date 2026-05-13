import { connectDB } from "@/lib/mongodb";
import { getShipmentById, deleteShipment } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/ont/shipment/[id]
 * Get a single shipment by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const shipment = await getShipmentById(id);

    if (!shipment) {
      return NextResponse.json(
        { success: false, error: "Shipment not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: shipment }, { status: 200 });
  } catch (error) {
    console.error("[Shipment Detail GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch shipment details",
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/ont/shipment/[id]
 * Delete a shipment and all its ONTs
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const user = auth.user;
  // Only admin and ont roles can delete
  if (!user || (user.username !== "admin" && user.username !== "ont")) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
  }

  try {
    await connectDB();

    const result = await deleteShipment(id);

    if (!result.success) {
      return NextResponse.json(result, { status: 404 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[Shipment Detail DELETE Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to delete shipment",
      },
      { status: 500 }
    );
  }
}
