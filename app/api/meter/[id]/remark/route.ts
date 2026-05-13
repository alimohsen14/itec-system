import { connectDB } from "@/lib/mongodb";
import { Meter } from "@/lib/models/Meter";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

/**
 * PUT /api/meter/[id]/remark
 * Update only the remark field of a meter
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  // Strict role protection: Only "meter" user can update remarks
  if (auth.user?.username !== "meter") {
    return NextResponse.json(
      { success: false, error: "Forbidden. Only meter user can update remarks." },
      { status: 403 }
    );
  }

  const { id } = await params;
  console.log("[Remark API] Request received for ID:", id);

  // 1. Validate MongoDB ObjectId
  if (!Types.ObjectId.isValid(id)) {
    console.error("[Remark API] Invalid Meter ID received:", id);
    return NextResponse.json(
      { success: false, error: "Invalid meter ID" },
      { status: 400 }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const { remark } = body;

    if (remark === undefined) {
      return NextResponse.json(
        { success: false, error: "Remark field is required" },
        { status: 400 }
      );
    }

    // 2. Perform Update using Service
    console.log("[Remark API] Updating remark for ID:", id, "to:", remark);
    
    const { updateMeter } = await import("@/lib/services/meterService");
    const updatedMeter = await updateMeter(id, { remark } as any);

    // 3. Double Check Write
    const verify = await Meter.findById(id).select("remark");
    console.log("[Remark API] Verification in DB after update:", verify?.remark);

    return NextResponse.json({
      success: true,
      data: updatedMeter,
      message: "Remark updated successfully",
    });
  } catch (error) {
    console.error("[Meter Remark PUT Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to update remark",
      },
      { status: 500 }
    );
  }
}
