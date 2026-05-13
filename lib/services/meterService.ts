import { Meter, type IMeter } from "@/lib/models/Meter";
import { MeterModel } from "@/lib/models/Model";
import { Status } from "@/lib/models/Status";
import { Disco } from "@/lib/models/Disco";
import { Batch } from "@/lib/models/Batch";
import { Types } from "mongoose";

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface GetAllMetersParams extends PaginationParams {
  search?: string;
  statusId?: string;
  modelId?: string;
  discoId?: string;
  batchId?: string;
}

export interface BulkCreateMetersParams {
  data: Omit<IMeter, "_id" | "createdAt" | "updatedAt">[];
}

export interface ImportedMeter {
  serialNumber: string;
  statusStr?: string | null;
  modelStr?: string | null;
  discoStr?: string | null;
  batchStr?: string | null;
  warrantyStart?: Date | null;
  warrantyExpiry?: Date | null;
}

export interface ImportExcelParams {
  meters: ImportedMeter[];
  modelId?: string;
  statusId?: string;
  discoId?: string;
  batchId?: string;
}

/**
 * Get all meters with pagination, search, and filters
 */
export async function getAllMeters(params: GetAllMetersParams) {
  const page = Math.max(params.page || 1, 1);
  const limit = Math.min(params.limit || 50, 1000);
  const skip = (page - 1) * limit;

  const query: any = {};

  // Add search filter if provided
  if (params.search) {
    query.serialNumber = { $regex: params.search, $options: "i" };
  }

  // Add category filters if provided
  if (params.statusId) query.statusId = params.statusId;
  if (params.modelId) query.modelId = params.modelId;
  if (params.discoId) query.discoId = params.discoId;
  if (params.batchId) query.batchId = params.batchId;

  try {
    const [data, totalCount, filteredCount] = await Promise.all([
      Meter.find(query)
        .populate("modelId")
        .populate("statusId")
        .populate("discoId")
        .populate("batchId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(), // Returns plain JS objects — all fields including remark are guaranteed
      Meter.estimatedDocumentCount(),
      Meter.countDocuments(query),
    ]);

    // Debug: confirm remark is present in first record
    if (data.length > 0) {
      console.log("[GET /api/meter] First meter remark:", (data[0] as any).remark);
    }

    return {
      success: true,
      data,
      page,
      limit,
      totalCount,
      filteredCount,
      totalPages: Math.ceil(filteredCount / limit),
    };
  } catch (error) {
    throw error;
  }
}

/**
 * Get meter by ID
 */
export async function getMeterById(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid meter ID");
  }

  const meter = await Meter.findById(id)
    .populate("modelId")
    .populate("statusId")
    .populate("discoId")
    .populate("batchId");

  if (!meter) {
    throw new Error("Meter not found");
  }

  return meter;
}

/**
 * Delete meter by ID
 */
export async function deleteMeterById(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid meter ID");
  }

  const meter = await Meter.findByIdAndDelete(id);

  if (!meter) {
    throw new Error("Meter not found");
  }

  return meter;
}

/**
 * Create single meter
 */
export async function createMeter(
  data: Omit<IMeter, "_id" | "createdAt" | "updatedAt">
) {
  // Check if meter already exists
  const existingMeter = await Meter.findOne({
    serialNumber: data.serialNumber,
  });

  if (existingMeter) {
    throw new Error(
      `Meter with serial number "${data.serialNumber}" already exists`
    );
  }

  const meter = await Meter.create(data);

  // Populate references
  await meter.populate("modelId");
  await meter.populate("statusId");
  await meter.populate("discoId");
  await meter.populate("batchId");

  return meter;
}

/**
 * Bulk create meters from Excel import
 * - Skips duplicates instead of failing
 * - Returns count of inserted and skipped
 */
export async function bulkCreateMeters(params: ImportExcelParams) {
  const { meters, modelId, statusId, discoId, batchId } = params;

  if (!meters || meters.length === 0) {
    throw new Error("No meters provided");
  }

  // Validate fallback ObjectIds if provided
  const ids = { modelId, statusId, discoId, batchId };
  for (const [key, value] of Object.entries(ids)) {
    if (value && !Types.ObjectId.isValid(value)) {
      throw new Error(`Invalid fallback ${key}`);
    }
  }

  // Filter out empty values and get unique serial numbers
  const uniqueMetersMap = new Map<string, ImportedMeter>();
  meters.forEach((m) => {
    if (m.serialNumber && m.serialNumber.trim()) {
      if (!uniqueMetersMap.has(m.serialNumber.trim())) {
        uniqueMetersMap.set(m.serialNumber.trim(), { ...m, serialNumber: m.serialNumber.trim() });
      }
    }
  });

  const uniqueSerialNumbers = Array.from(uniqueMetersMap.keys());

  if (uniqueSerialNumbers.length === 0) {
    throw new Error("No valid serial numbers to import");
  }

  // Check which serial numbers already exist
  const existingMeters = await Meter.find({
    serialNumber: { $in: uniqueSerialNumbers },
  }).select("serialNumber");

  const existingSerialNumbers = new Set(
    existingMeters.map((m) => m.serialNumber)
  );

  // Helper for case-insensitive matching and auto-creation
  const resolveReferences = async (
    ModelClass: any,
    fieldName: string,
    extraFields: any = {}
  ) => {
    const uniqueStrs = new Set<string>();
    uniqueMetersMap.forEach((m) => {
      const val = (m as any)[`${fieldName}Str`];
      if (val) uniqueStrs.add(val.trim());
    });

    const strToIdMap = new Map<string, Types.ObjectId>();
    if (uniqueStrs.size === 0) return strToIdMap;

    // Find existing
    const existing = await ModelClass.find({
      name: { $in: Array.from(uniqueStrs).map(s => new RegExp(`^${s}$`, "i")) }
    });

    existing.forEach((doc: any) => {
      // Find the exact original string to map correctly (case-insensitive)
      const orig = Array.from(uniqueStrs).find(s => s.toLowerCase() === doc.name.toLowerCase());
      if (orig) strToIdMap.set(orig, doc._id);
    });

    // Create missing
    const missing = Array.from(uniqueStrs).filter((s) => !strToIdMap.has(s));
    if (missing.length > 0) {
      const toCreate = missing.map((s) => ({
        name: s,
        label: s,
        ...extraFields,
      }));
      const created = await ModelClass.insertMany(toCreate, { ordered: false });
      created.forEach((doc: any) => {
        const orig = Array.from(uniqueStrs).find(s => s.toLowerCase() === doc.name.toLowerCase());
        if (orig) strToIdMap.set(orig, doc._id);
      });
    }

    return strToIdMap;
  };

  // Resolve Batch separately because it has batchCode instead of name
  const resolveBatches = async (discoMap: Map<string, Types.ObjectId>) => {
    const uniqueStrs = new Set<string>();
    uniqueMetersMap.forEach((m) => {
      if (m.batchStr) uniqueStrs.add(m.batchStr.trim());
    });

    const strToIdMap = new Map<string, Types.ObjectId>();
    if (uniqueStrs.size === 0) return strToIdMap;

    const existing = await Batch.find({
      batchCode: { $in: Array.from(uniqueStrs).map(s => new RegExp(`^${s}$`, "i")) }
    });

    existing.forEach((doc: any) => {
      const orig = Array.from(uniqueStrs).find(s => s.toLowerCase() === doc.batchCode.toLowerCase());
      if (orig) strToIdMap.set(orig, doc._id);
    });

    const missing = Array.from(uniqueStrs).filter((s) => !strToIdMap.has(s));
    if (missing.length > 0) {
      // For new batches, we need discoId. If a meter has a new batch, what discoId to use?
      // Best effort: pick the fallback discoId, or try to get it from the meter's discoStr mapped id.
      const toCreate = missing.map((s) => {
        // Find a meter using this batch string to get its discoId
        const meterUsingBatch = Array.from(uniqueMetersMap.values()).find(m => m.batchStr?.trim() === s);
        let resolvedDiscoId = discoId ? new Types.ObjectId(discoId) : null;
        if (meterUsingBatch && meterUsingBatch.discoStr) {
           resolvedDiscoId = discoMap.get(meterUsingBatch.discoStr.trim()) || resolvedDiscoId;
        }

        return {
          batchCode: s,
          discoId: resolvedDiscoId,
          mfgYear: new Date().getFullYear(),
        };
      });
      
      // Filter out batches without discoId as it is required in schema, though might fail if disco not provided.
      const validToCreate = toCreate.filter(b => b.discoId);
      if (validToCreate.length > 0) {
        const created = await Batch.insertMany(validToCreate, { ordered: false });
        created.forEach((doc: any) => {
          const orig = Array.from(uniqueStrs).find(s => s.toLowerCase() === doc.batchCode.toLowerCase());
          if (orig) strToIdMap.set(orig, doc._id);
        });
      }
    }

    return strToIdMap;
  };

  const statusMap = await resolveReferences(Status, "status");
  const modelMap = await resolveReferences(MeterModel, "model");
  const discoMap = await resolveReferences(Disco, "disco");
  const batchMap = await resolveBatches(discoMap);

  // Prepare data for insertion
  const metersToInsert = uniqueSerialNumbers
    .filter((sn) => !existingSerialNumbers.has(sn))
    .map((serialNumber) => {
      const meterData = uniqueMetersMap.get(serialNumber)!;
      
      const resolvedStatusId = (meterData.statusStr && statusMap.get(meterData.statusStr.trim())) || (statusId ? new Types.ObjectId(statusId) : null);
      const resolvedModelId = (meterData.modelStr && modelMap.get(meterData.modelStr.trim())) || (modelId ? new Types.ObjectId(modelId) : null);
      const resolvedDiscoId = (meterData.discoStr && discoMap.get(meterData.discoStr.trim())) || (discoId ? new Types.ObjectId(discoId) : null);
      const resolvedBatchId = (meterData.batchStr && batchMap.get(meterData.batchStr.trim())) || (batchId ? new Types.ObjectId(batchId) : null);

      return {
        serialNumber: serialNumber,
        modelId: resolvedModelId,
        statusId: resolvedStatusId,
        discoId: resolvedDiscoId,
        batchId: resolvedBatchId,
        warrantyStart: meterData.warrantyStart,
        warrantyExpiry: meterData.warrantyExpiry,
      };
    });

  let insertedCount = 0;

  // Bulk insert with ordered: false to skip individual errors
  if (metersToInsert.length > 0) {
    try {
      const result = await Meter.insertMany(metersToInsert, { ordered: false });
      insertedCount = result.length;
    } catch (error: any) {
      // insertMany throws even with ordered:false, but still inserts valid documents
      // Check how many were actually inserted
      if (error.insertedDocs) {
        insertedCount = error.insertedDocs.length;
      } else {
        // If error.insertedDocs is not available, query the database
        const inserted = await Meter.countDocuments({
          serialNumber: { $in: metersToInsert.map((m) => m.serialNumber) },
        });
        insertedCount = inserted;
      }
    }
  }

  const skippedCount = uniqueSerialNumbers.length - insertedCount;

  return {
    totalProcessed: uniqueSerialNumbers.length,
    inserted: insertedCount,
    skipped: skippedCount,
    duplicateSerialNumbers: Array.from(existingSerialNumbers),
  };
}

/**
 * Search meters by serial number
 */
export async function searchMeters(
  serialNumber: string,
  params: PaginationParams
) {
  const page = Math.max(params.page || 1, 1);
  const limit = Math.min(params.limit || 50, 1000);
  const skip = (page - 1) * limit;

  const query = {
    serialNumber: { $regex: serialNumber, $options: "i" },
  };

  const [data, total] = await Promise.all([
    Meter.find(query)
      .populate("modelId")
      .populate("statusId")
      .populate("discoId")
      .populate("batchId")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(), // Returns plain objects with all fields including remark
    Meter.countDocuments(query),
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
}

export async function updateMeter(id: string, updateData: Partial<IMeter>) {
  const meter = await Meter.findById(id);
  if (!meter) {
    throw new Error("Meter not found");
  }

  // List of fields allowed to be updated through this method
  const allowedUpdates: (keyof IMeter)[] = ["statusId", "modelId", "discoId", "batchId", "remark"];
  
  Object.keys(updateData).forEach((key) => {
    if (allowedUpdates.includes(key as keyof IMeter)) {
      (meter as any)[key] = (updateData as any)[key];
    }
  });

  await meter.save();
  
  // Re-populate for the response
  await meter.populate(["statusId", "modelId", "discoId", "batchId"]);
  
  return meter;
}
