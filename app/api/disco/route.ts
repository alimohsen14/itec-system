import { connectDB } from "@/lib/mongodb";
import { Disco } from "@/lib/models/Disco";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;
  try {
    await connectDB();

    const discos = await Disco.find().sort({ createdAt: -1 });

    return NextResponse.json(
      {
        success: true,
        data: discos,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Disco GET Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch discos",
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
    const { name } = body;

    if (!name) {
      return NextResponse.json(
        {
          success: false,
          error: "Name is required",
        },
        { status: 400 }
      );
    }

    // Check if disco already exists
    const existingDisco = await Disco.findOne({ name: name.toLowerCase() });
    if (existingDisco) {
      return NextResponse.json(
        {
          success: false,
          error: "Disco with this name already exists",
        },
        { status: 409 }
      );
    }

    const newDisco = await Disco.create({ name });

    return NextResponse.json(
      {
        success: true,
        data: newDisco,
        message: "Disco created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Disco POST Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create disco",
      },
      { status: 500 }
    );
  }
}
