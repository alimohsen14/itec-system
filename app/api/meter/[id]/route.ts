import { connectDB } from "@/lib/mongodb";
import { updateMeter } from "@/lib/services/meterService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

/**
 * PUT /api/meter/[id]
 * Update meter fields (status, model, disco, batch, etc.)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  // Strict role protection: Only "meter" user can update records
  if (auth.user?.username !== "meter") {
    return NextResponse.json(
      { success: false, error: "Forbidden. Only meter user can modify records." },
      { status: 403 }
    );
  }

  const { id } = await params;

  // 1. Validate MongoDB ObjectId
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { success: false, error: "Invalid meter ID" },
      { status: 400 }
    );
  }

  try {
    await connectDB();
    const updateData = await request.json();

    // 2. Validate IDs in payload if present
    const idFields = ["statusId", "modelId", "discoId", "batchId"];
    for (const field of idFields) {
      if (updateData[field] && !Types.ObjectId.isValid(updateData[field])) {
        return NextResponse.json(
          { success: false, error: `Invalid ID for ${field}` },
          { status: 400 }
        );
      }
    }

    // 3. Perform Update using Service
    const updatedMeter = await updateMeter(id, updateData);

    return NextResponse.json({
      success: true,
      data: updatedMeter,
      message: "Meter updated successfully",
    });
  } catch (error) {
    console.error("[Meter PUT Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to update meter",
      },
      { status: 500 }
    );
  }
}
