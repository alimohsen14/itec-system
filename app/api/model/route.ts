import { connectDB } from "@/lib/mongodb";
import { MeterModel } from "@/lib/models/Model";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;
  try {
    await connectDB();

    const models = await MeterModel.find().sort({ createdAt: -1 });

    return NextResponse.json(
      {
        success: true,
        data: models,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Model GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch models",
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

    // Check if model already exists
    const existingModel = await MeterModel.findOne({ name: name.toLowerCase() });
    if (existingModel) {
      return NextResponse.json(
        {
          success: false,
          error: "Model with this name already exists",
        },
        { status: 409 }
      );
    }

    const newModel = await MeterModel.create({ name, label });

    return NextResponse.json(
      {
        success: true,
        data: newModel,
        message: "Model created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Model POST Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create model",
      },
      { status: 500 }
    );
  }
}
