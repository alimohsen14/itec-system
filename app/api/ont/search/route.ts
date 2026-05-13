import { connectDB } from "@/lib/mongodb";
import { searchONTGlobal } from "@/lib/services/ontService";
import { requireAuth } from "@/lib/middleware/auth";
import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/ont/search?serial=XXXX
 * Global search for ONT by serial number
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const serial = searchParams.get("serial");

  if (!serial) {
    return NextResponse.json(
      { success: false, error: "Serial number is required" },
      { status:400 }
    );
  }

  try {
    await connectDB();
    const ont = await searchONTGlobal(serial);

    if (!ont) {
      return NextResponse.json(
        { success: false, error: "ONT not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: ont }, { status: 200 });
  } catch (error) {
    console.error("[ONT Search API Error]:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to search ONT",
      },
      { status: 500 }
    );
  }
}
