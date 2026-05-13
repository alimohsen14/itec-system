import { connectDB } from "@/lib/mongodb";
import { getBatches, getBatchById } from "@/lib/services/batchService";
import { Batch } from "@/lib/models/Batch";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

/**
 * GET /api/batch
 * Get batches, optionally filtered by disco
 * Query params:
 *   - discoId: string (optional)
 *   - page: number (default: 1)
 *   - limit: number (default: 50)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const discoId = searchParams.get("discoId") || undefined;
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");

    const result = await getBatches({
      discoId,
      page,
      limit,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[Batch GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch batches",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/batch
 * Create new batch
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const body = await request.json();
    const { batchCode, discoId, mfgYear } = body;

    if (!batchCode || !discoId || !mfgYear) {
      return NextResponse.json(
        {
          success: false,
          error: "Batch code, disco ID, and manufacturing year are required",
        },
        { status: 400 }
      );
    }

    // Validate ObjectId
    if (!Types.ObjectId.isValid(discoId)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid disco ID",
        },
        { status: 400 }
      );
    }

    // Check if batch already exists
    const existingBatch = await Batch.findOne({ batchCode });
    if (existingBatch) {
      return NextResponse.json(
        {
          success: false,
          error: "Batch with this code already exists",
        },
        { status: 409 }
      );
    }

    const newBatch = await Batch.create({ batchCode, discoId, mfgYear });
    await newBatch.populate("discoId");

    return NextResponse.json(
      {
        success: true,
        data: newBatch,
        message: "Batch created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Batch POST Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create batch",
      },
      { status: 500 }
    );
  }
}
