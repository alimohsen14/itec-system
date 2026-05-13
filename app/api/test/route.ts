import { connectDB } from "@/lib/mongodb";
import { Status } from "@/lib/models/Status";

export async function GET() {
  try {
    await connectDB();

    // Test creating a sample status if none exist
    let testStatus = await Status.findOne({ name: "test" });
    if (!testStatus) {
      testStatus = await Status.create({
        name: "test",
        label: "Test Status",
      });
    }

    return Response.json({
      message: "DB connected 🔥",
      database: "Connected to MongoDB",
      testStatus: testStatus,
      endpoints: {
        status: "/api/status",
        model: "/api/model",
        disco: "/api/disco",
        batch: "/api/batch",
        meter: "/api/meter",
      },
    });
  } catch (error) {
    console.error("API Error:", error);
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}