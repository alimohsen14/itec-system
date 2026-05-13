import { connectDB } from "@/lib/mongodb";
import {
  getAllMeters,
  searchMeters,
  createMeter,
} from "@/lib/services/meterService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

/**
 * GET /api/meter
 * Get all meters with pagination and optional search
 * Query params:
 *   - page: number (default: 1)
 *   - limit: number (default: 50, max: 1000)
 *   - search: string (search by serial number)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");
    const search = searchParams.get("search") || undefined;
    const statusId = searchParams.get("statusId") || undefined;
    const modelId = searchParams.get("modelId") || undefined;
    const discoId = searchParams.get("discoId") || undefined;
    const batchId = searchParams.get("batchId") || undefined;

    // Validate pagination parameters
    if (isNaN(page) || page < 1) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid page number",
        },
        { status: 400 }
      );
    }

    if (isNaN(limit) || limit < 1 || limit > 1000) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid limit (must be between 1 and 1000)",
        },
        { status: 400 }
      );
    }

    // Use unified service call
    const result = await getAllMeters({ 
      page, 
      limit, 
      search, 
      statusId, 
      modelId, 
      discoId, 
      batchId 
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[Meter GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch meters",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/meter
 * Create a single meter
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const body = await request.json();
    const {
      serialNumber,
      modelId,
      statusId,
      discoId,
      batchId,
      warehouseReceipt,
      reason,
      warrantyStart,
      warrantyExpiry,
    } = body;

    // Validation
    if (!serialNumber || !modelId || !statusId || !discoId || !batchId) {
      return NextResponse.json(
        {
          success: false,
          error: "Serial number, model ID, status ID, disco ID, and batch ID are required",
        },
        { status: 400 }
      );
    }

    // Validate ObjectIds
    const ids = { modelId, statusId, discoId, batchId };
    for (const [key, value] of Object.entries(ids)) {
      if (!Types.ObjectId.isValid(value as string)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid ${key}`,
          },
          { status: 400 }
        );
      }
    }

    const meter = await createMeter({
      serialNumber,
      modelId,
      statusId,
      discoId,
      batchId,
      warehouseReceipt,
      reason,
      warrantyStart: warrantyStart ? new Date(warrantyStart) : undefined,
      warrantyExpiry: warrantyExpiry ? new Date(warrantyExpiry) : undefined,
    } as any);

    return NextResponse.json(
      {
        success: true,
        data: meter,
        message: "Meter created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Meter POST Error]:", error);

    // Handle duplicate key error
    if (
      error instanceof Error &&
      error.message.includes("already exists")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create meter",
      },
      { status: 500 }
    );
  }
}
