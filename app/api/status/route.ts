import { connectDB } from "@/lib/mongodb";
import { Status } from "@/lib/models/Status";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;
  try {
    await connectDB();

    const statuses = await Status.find().sort({ createdAt: -1 });

    return NextResponse.json(
      {
        success: true,
        data: statuses,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Status GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch statuses",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await connectDB();

    const body = await request.json();
    const { name, label } = body;

    if (!name || !label) {
      return NextResponse.json(
        {
          success: false,
          error: "Name and label are required",
        },
        { status: 400 }
      );
    }

    // Check if status already exists
    const existingStatus = await Status.findOne({ name: name.toLowerCase() });
    if (existingStatus) {
      return NextResponse.json(
        {
          success: false,
          error: "Status with this name already exists",
        },
        { status: 409 }
      );
    }

    const newStatus = await Status.create({ name, label });

    return NextResponse.json(
      {
        success: true,
        data: newStatus,
        message: "Status created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Status POST Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create status",
      },
      { status: 500 }
    );
  }
}
