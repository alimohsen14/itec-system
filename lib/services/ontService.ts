import { ONT, type IONT } from "@/lib/models/ONT";
import { ONTShipment, type IONTShipment } from "@/lib/models/ONTShipment";
import { Types } from "mongoose";

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface GetAllShipmentsParams extends PaginationParams {
  search?: string;
}

export interface GetONTsByShipmentParams extends PaginationParams {
  search?: string;
  createdDateFrom?: string;
  createdDateTo?: string;
  warrantyExpiryFrom?: string;
  warrantyExpiryTo?: string;
  warrantyStatus?: string;
}

export interface ImportONTParams {
  serials: string[];
  model: string;
  make: string;
  deliveryDate: Date;
  existingShipmentId?: string; // For chunked uploads - add to existing shipment
}

/**
 * Get all ONT Shipments with pagination
 */
export async function getAllShipments(params: GetAllShipmentsParams) {
  const page = Math.max(params.page || 1, 1);
  const limit = Math.min(params.limit || 12, 100); // Admin dashboard uses cards, smaller limit
  const skip = (page - 1) * limit;

  const query: any = {};

  try {
    const [data, totalCount] = await Promise.all([
      ONTShipment.find(query)
        .sort({ deliveryDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ONTShipment.countDocuments(query),
    ]);

    return {
      success: true,
      data,
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    };
  } catch (error) {
    console.error("[getAllShipments Service Error]:", error);
    throw error;
  }
}

/**
 * Get a single shipment by ID
 */
export async function getShipmentById(id: string) {
  console.log("[getShipmentById] Looking up ID:", id);
  if (!Types.ObjectId.isValid(id)) {
    console.error("[getShipmentById] Invalid ID format:", id);
    throw new Error("Invalid shipment ID");
  }
  const shipment = await ONTShipment.findById(id).lean();
  if (!shipment) {
    console.warn("[getShipmentById] No shipment found for ID:", id);
  }
  return shipment;
}

/**
 * Get ONTs belonging to a specific shipment
 */
export async function getONTsByShipment(shipmentId: string, params: GetONTsByShipmentParams) {
  if (!Types.ObjectId.isValid(shipmentId)) {
    throw new Error("Invalid shipment ID");
  }

  const page = Math.max(params.page || 1, 1);
  const limit = Math.min(params.limit || 50, 1000);
  const skip = (page - 1) * limit;

  const query: any = { shipmentId };

  if (params.search) {
    query.serialNumber = { $regex: params.search, $options: "i" };
  }

  try {
    console.log(`[getONTsByShipment] Querying for shipmentId: ${shipmentId}, search: ${params.search || 'none'}, createdDateFrom: ${params.createdDateFrom || 'none'}, createdDateTo: ${params.createdDateTo || 'none'}, warrantyExpiryFrom: ${params.warrantyExpiryFrom || 'none'}, warrantyExpiryTo: ${params.warrantyExpiryTo || 'none'}, warrantyStatus: ${params.warrantyStatus || 'none'}`);

    const allData = await ONT.find(query)
      .sort({ serialNumber: 1 })
      .populate("shipmentId")
      .lean();

    let filteredData = allData;

    if (params.createdDateFrom || params.createdDateTo) {
      const fromDate = params.createdDateFrom ? new Date(`${params.createdDateFrom}T00:00:00`) : null;
      const toDate = params.createdDateTo ? new Date(`${params.createdDateTo}T23:59:59.999`) : null;

      filteredData = filteredData.filter((ont: any) => {
        const createdAt = ont.createdAt ? new Date(ont.createdAt) : null;
        if (!createdAt) return false;
        if (fromDate && createdAt < fromDate) return false;
        if (toDate && createdAt > toDate) return false;
        return true;
      });
    }

    if (params.warrantyExpiryFrom || params.warrantyExpiryTo) {
      const fromDate = params.warrantyExpiryFrom ? new Date(`${params.warrantyExpiryFrom}T00:00:00`) : null;
      const toDate = params.warrantyExpiryTo ? new Date(`${params.warrantyExpiryTo}T23:59:59.999`) : null;

      filteredData = filteredData.filter((ont: any) => {
        const warrantyExpiry = ont.warrantyExpiry ? new Date(ont.warrantyExpiry) : null;
        if (!warrantyExpiry) return false;
        if (fromDate && warrantyExpiry < fromDate) return false;
        if (toDate && warrantyExpiry > toDate) return false;
        return true;
      });
    }

    if (params.warrantyStatus && params.warrantyStatus !== "all") {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      filteredData = filteredData.filter((ont: any) => {
        if (!ont.warrantyExpiry) return false;
        const warrantyExpiry = new Date(ont.warrantyExpiry);
        warrantyExpiry.setHours(0, 0, 0, 0);

        if (params.warrantyStatus === "expired") {
          return warrantyExpiry < today;
        }

        if (params.warrantyStatus === "active") {
          return warrantyExpiry >= today;
        }

        return true;
      });
    }

    const totalCount = filteredData.length;
    const data = filteredData.slice(skip, skip + limit);

    console.log(`[getONTsByShipment] Found ${totalCount} records after filtering.`);

    return {
      success: true,
      data,
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    };
  } catch (error) {
    console.error("[getONTsByShipment Service Error]:", error);
    throw error;
  }
}

/**
 * Bulk create ONTs and a corresponding shipment
 */
export async function bulkCreateONTs(params: ImportONTParams) {
  const { serials, model, make, deliveryDate, existingShipmentId } = params;

  if (!serials || serials.length === 0) {
    throw new Error("No serial numbers provided");
  }

  // Sanitize and deduplicate serials from input
  const uniqueSerials = Array.from(new Set(serials.map(s => s.trim().toUpperCase()).filter(s => s.length > 0)));

  if (uniqueSerials.length === 0) {
    throw new Error("No valid serial numbers to import");
  }

  // 1. Get or Create the Shipment Record
  let shipment;
  if (existingShipmentId) {
    console.log(`[bulkCreateONTs] Adding to existing shipment: ${existingShipmentId}`);
    shipment = await ONTShipment.findById(existingShipmentId);
    if (!shipment) {
      throw new Error(`Shipment ${existingShipmentId} not found`);
    }
  } else {
    console.log(`[bulkCreateONTs] Creating new shipment`);
    shipment = await ONTShipment.create({
      deliveryDate,
      model,
      make,
      totalCount: uniqueSerials.length,
    });
  }

  console.log(`[bulkCreateONTs] Processing ${uniqueSerials.length} unique serials for shipment: ${shipment._id}`);

  // Calculate Default Dates
  const defaultActivationDate = new Date(deliveryDate);
  defaultActivationDate.setMonth(defaultActivationDate.getMonth() + 4);

  const defaultWarrantyExpiry = new Date(defaultActivationDate);
  defaultWarrantyExpiry.setMonth(defaultWarrantyExpiry.getMonth() + 24);

  // --- MANUAL TEST INSERT (Verification Task 5) ---
  if (uniqueSerials.length > 0) {
    try {
      console.log("[bulkCreateONTs] Attempting manual test insert of ONE serial:", uniqueSerials[0]);
      const testDoc = {
        serialNumber: uniqueSerials[0],
        shipmentId: shipment._id,
        activationDate: defaultActivationDate,
        warrantyExpiry: defaultWarrantyExpiry,
      };
      const testResult = await ONT.create(testDoc);
      console.log("[bulkCreateONTs] Manual test insert SUCCESS:", testResult._id);
      // Delete it so we don't mess up the bulk insert if we don't want duplicates yet 
      await ONT.deleteOne({ _id: testResult._id });
      console.log("[bulkCreateONTs] Manual test insert deleted for bulk retry.");
    } catch (testError: any) {
      console.error("[bulkCreateONTs] Manual test insert FAILED:", testError.message);
    }
  }

  // 2. Prepare documents for insertion
  const docsToInsert = uniqueSerials.map(sn => ({
    serialNumber: sn,
    shipmentId: shipment._id,
    activationDate: defaultActivationDate,
    warrantyExpiry: defaultWarrantyExpiry,
  }));

  console.log(`[bulkCreateONTs] Payload size: ${docsToInsert.length} documents`);

  let insertedCount = 0;

  // 3. Insert in batches of 1000 for memory safety
  const BATCH_SIZE = 1000;
  for (let i = 0; i < docsToInsert.length; i += BATCH_SIZE) {
    const batch = docsToInsert.slice(i, i + BATCH_SIZE);
    try {
      console.log(`[bulkCreateONTs] Inserting batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} docs)...`);
      // ordered: false allows continuing insertion if some serials already exist
      const result = await ONT.insertMany(batch, { ordered: false, rawResult: true }) as any;
      const count = result.insertedCount || (Array.isArray(result) ? result.length : 0);
      insertedCount += count;
      console.log(`[bulkCreateONTs] Batch inserted successfully. Current total: ${insertedCount}`);
    } catch (error: any) {
      // Handle bulk write errors (usually duplicates)
      console.warn(`[bulkCreateONTs] Batch ${Math.floor(i / BATCH_SIZE) + 1} had errors (expected if duplicates exist)`);
      if (error.result && error.result.nInserted) {
        insertedCount += error.result.nInserted;
        console.log(`[bulkCreateONTs] Extracted ${error.result.nInserted} successes from bulk error result.`);
      } else if (error.insertedDocs) {
        insertedCount += error.insertedDocs.length;
        console.log(`[bulkCreateONTs] Extracted ${error.insertedDocs.length} successes from insertedDocs.`);
      } else {
        console.error(`[bulkCreateONTs] Unhandled batch error:`, error.message);
        // Fallback: verify count in DB for this shipment
        const inDB = await ONT.countDocuments({
          shipmentId: shipment._id
        });
        insertedCount = inDB;
        console.log(`[bulkCreateONTs] Fallback count from DB: ${insertedCount}`);
      }
    }
  }

  console.log(`[bulkCreateONTs] Final counts - Total: ${uniqueSerials.length}, Inserted: ${insertedCount}, Skipped: ${uniqueSerials.length - insertedCount}`);

  // Update shipment totalCount
  const skippedCount = uniqueSerials.length - insertedCount;
  if (existingShipmentId) {
    // For chunked uploads: add to existing count
    shipment.totalCount = (shipment.totalCount || 0) + insertedCount;
    await shipment.save();
    console.log(`[bulkCreateONTs] Updated existing shipment totalCount to: ${shipment.totalCount}`);
  } else {
    // For new shipments: set to inserted count if some were skipped
    if (insertedCount !== uniqueSerials.length) {
      shipment.totalCount = insertedCount;
      await shipment.save();
    }
  }

  return {
    success: true,
    shipmentId: shipment._id,
    totalProcessed: uniqueSerials.length,
    inserted: insertedCount,
    skipped: skippedCount,
  };
}

export interface ActivationData {
  serial: string;
  openingTime: Date;
}

/**
 * Bulk activate ONTs from activation file
 */
export async function activateONTs(activations: ActivationData[]) {
  if (!activations || activations.length === 0) {
    throw new Error("No activation data provided");
  }

  // 1. Group by serial for faster lookup
  const activationMap = new Map<string, Date>();
  for (const item of activations) {
    const serial = item.serial.trim().toUpperCase();
    if (serial && item.openingTime) {
      activationMap.set(serial, item.openingTime);
    }
  }

  const serialsToFind = Array.from(activationMap.keys());
  let totalProcessed = 0;
  let totalUpdated = 0;

  // 2. Process in batches to handle 100k+ records
  const BATCH_SIZE = 1000;
  for (let i = 0; i < serialsToFind.length; i += BATCH_SIZE) {
    const batchSerials = serialsToFind.slice(i, i + BATCH_SIZE);
    
    // Find ONTs in DB for this batch and populate shipment to get deliveryDate
    const existingONTs = await ONT.find({
      serialNumber: { $in: batchSerials }
    }).populate("shipmentId").lean();

    if (existingONTs.length === 0) continue;

    const bulkOps = [];

    for (const ont of existingONTs) {
      const openingTime = activationMap.get(ont.serialNumber);
      if (!openingTime) continue;

      const shipment = ont.shipmentId as any;
      const creationDate = shipment?.deliveryDate || ont.createdAt || new Date();
      
      const defaultActivationDate = new Date(creationDate);
      defaultActivationDate.setMonth(defaultActivationDate.getMonth() + 4);

      let targetActivationDate: Date;
      if (openingTime < defaultActivationDate) {
        targetActivationDate = openingTime;
      } else {
        targetActivationDate = defaultActivationDate;
      }

      const existingActivationDate = ont.activationDate ? new Date(ont.activationDate) : null;

      const isStillDefaultActivation = !existingActivationDate || existingActivationDate.getTime() === defaultActivationDate.getTime();

      if (ont.isActivationLocked) {
        continue;
      }

      if (existingActivationDate && !isStillDefaultActivation) {
        bulkOps.push({
          updateOne: {
            filter: { _id: ont._id },
            update: {
              $set: {
                isActivationLocked: true,
              }
            }
          }
        });
        continue;
      }

      const warrantyExpiry = new Date(targetActivationDate);
      warrantyExpiry.setMonth(warrantyExpiry.getMonth() + 24);

      bulkOps.push({
        updateOne: {
          filter: { _id: ont._id },
          update: {
            $set: {
              activationDate: targetActivationDate,
              warrantyExpiry: warrantyExpiry,
              isActivationLocked: true,
            }
          }
        }
      });
    }

    if (bulkOps.length > 0) {
      const result = await ONT.bulkWrite(bulkOps, { ordered: false });
      totalUpdated += result.modifiedCount || 0;
    }
    totalProcessed += batchSerials.length;
    console.log(`[activateONTs] Processed batch: ${totalProcessed}/${serialsToFind.length}, Updated: ${totalUpdated}`);
  }

  return {
    success: true,
    totalFound: totalProcessed,
    updated: totalUpdated,
    skipped: serialsToFind.length - totalUpdated
  };
}

/**
 * Global search for an ONT by serial number
 */
export async function searchONTGlobal(serial: string) {
  if (!serial) throw new Error("Serial number is required");
  
  const normalizedSerial = serial.trim().toUpperCase();
  
  try {
    const ont = await ONT.findOne({ serialNumber: normalizedSerial })
      .populate("shipmentId")
      .lean();
      
    return ont;
  } catch (error) {
    console.error(`[searchONTGlobal] Error searching for serial ${serial}:`, error);
    throw error;
  }
}

/**
 * Delete a shipment and all linked ONTs
 */
export async function deleteShipment(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid shipment ID");
  }

  const shipmentId = new Types.ObjectId(id);

  try {
    console.log(`[deleteShipment] Starting deletion for shipment: ${id}`);
    
    // 1. Delete all ONTs linked to this shipment
    const ontDeleteResult = await ONT.deleteMany({ shipmentId });
    console.log(`[deleteShipment] Deleted ${ontDeleteResult.deletedCount} ONTs linked to shipment ${id}`);

    // 2. Delete the shipment itself
    const shipmentDeleteResult = await ONTShipment.deleteOne({ _id: shipmentId });
    
    if (shipmentDeleteResult.deletedCount === 0) {
      console.warn(`[deleteShipment] Shipment ${id} not found in database during deletion`);
      return { success: false, error: "Shipment not found" };
    }

    console.log(`[deleteShipment] Shipment ${id} deleted successfully`);

    return {
      success: true,
      deletedONTs: ontDeleteResult.deletedCount,
    };
  } catch (error) {
    console.error(`[deleteShipment] Error during deletion of shipment ${id}:`, error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Warranty Expiry Count (read-only reporting)
// ---------------------------------------------------------------------------

export interface WarrantyCountParams {
  /** Exact date in "YYYY-MM-DD" format. Takes priority over month/year. */
  date?: string;
  /** Month number 1–12. Must be combined with year. */
  month?: number;
  /** Four-digit year. Used alone for a full-year query, or with month. */
  year?: number;
  /**
   * Optional – when supplied, limits the count to ONTs belonging to this
   * shipment only. When omitted the count runs across the whole collection.
   */
  shipmentId?: string;
}

/**
 * Count ONTs whose warrantyExpiry falls within the requested period.
 *
 * Three modes (evaluated in priority order):
 *   1. Exact date  – date param provided
 *   2. Month+year  – month + year both provided
 *   3. Full year   – year only
 *
 * Pass shipmentId to scope the count to a single shipment;
 * omit it for a global count across all ONTs.
 *
 * Uses countDocuments for efficiency – no documents are fetched.
 * Does NOT modify any record.
 */
export async function countONTsByWarrantyExpiry(
  params: WarrantyCountParams
): Promise<number> {
  let from: Date;
  let to: Date;

  if (params.date) {
    // Mode 1 – exact calendar day
    from = new Date(`${params.date}T00:00:00`);
    to   = new Date(`${params.date}T23:59:59.999`);
  } else if (params.month !== undefined && params.year !== undefined) {
    // Mode 2 – month + year
    // Month in Date constructor is 0-indexed
    from = new Date(params.year, params.month - 1, 1, 0, 0, 0, 0);
    to   = new Date(params.year, params.month, 0, 23, 59, 59, 999); // day 0 of next month = last day of requested month
  } else if (params.year !== undefined) {
    // Mode 3 – full year
    from = new Date(params.year, 0, 1, 0, 0, 0, 0);   // Jan 1
    to   = new Date(params.year, 11, 31, 23, 59, 59, 999); // Dec 31
  } else {
    throw new Error(
      "countONTsByWarrantyExpiry: at least one of date, month+year, or year must be provided."
    );
  }

  // Build the MongoDB query – optionally scoped to a single shipment
  const query: Record<string, unknown> = {
    warrantyExpiry: { $gte: from, $lte: to },
  };
  if (params.shipmentId) {
    query.shipmentId = new Types.ObjectId(params.shipmentId);
  }

  console.log(
    `[countONTsByWarrantyExpiry] Counting ONTs with warrantyExpiry between ${from.toISOString()} and ${to.toISOString()}` +
    (params.shipmentId ? ` scoped to shipment ${params.shipmentId}` : " (global)")
  );

  const count = await ONT.countDocuments(query);

  console.log(`[countONTsByWarrantyExpiry] Result: ${count}`);
  return count;
}
