import { Batch } from "@/lib/models/Batch";
import { Types } from "mongoose";

export interface GetBatchesParams {
  discoId?: string;
  page?: number;
  limit?: number;
}

/**
 * Get all batches, optionally filtered by disco
 */
export async function getBatches(params: GetBatchesParams) {
  const page = Math.max(params.page || 1, 1);
  const limit = Math.min(params.limit || 50, 1000);
  const skip = (page - 1) * limit;

  const query: any = {};

  // Add disco filter if provided
  if (params.discoId) {
    if (!Types.ObjectId.isValid(params.discoId)) {
      throw new Error("Invalid disco ID");
    }
    query.discoId = new Types.ObjectId(params.discoId);
  }

  try {
    const [data, total] = await Promise.all([
      Batch.find(query)
        .populate("discoId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Batch.countDocuments(query),
    ]);

    return {
      success: true,
      data,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    throw error;
  }
}

/**
 * Get batch by ID
 */
export async function getBatchById(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid batch ID");
  }

  const batch = await Batch.findById(id).populate("discoId");

  if (!batch) {
    throw new Error("Batch not found");
  }

  return batch;
}
