import mongoose, { Schema, Document, Types } from "mongoose";
// Import referenced models to ensure they're registered
import "@/lib/models/Model";
import "@/lib/models/Status";
import "@/lib/models/Disco";
import "@/lib/models/Batch";

export interface IMeter extends Document {
  serialNumber: string;
  modelId: Types.ObjectId;
  statusId: Types.ObjectId;
  discoId: Types.ObjectId;
  batchId: Types.ObjectId;
  warehouseReceipt?: string;
  reason?: string;
  warrantyStart?: Date;
  warrantyExpiry?: Date;
  remark: string;
  createdAt: Date;
  updatedAt: Date;
}

const meterSchema = new Schema<IMeter>(
  {
    serialNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    modelId: {
      type: Schema.Types.ObjectId,
      ref: "MeterModel",
      required: true,
    },
    statusId: {
      type: Schema.Types.ObjectId,
      ref: "Status",
      required: true,
    },
    discoId: {
      type: Schema.Types.ObjectId,
      ref: "Disco",
      required: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
    },
    warehouseReceipt: {
      type: String,
      trim: true,
    },
    reason: {
      type: String,
      trim: true,
    },
    warrantyStart: {
      type: Date,
    },
    warrantyExpiry: {
      type: Date,
    },
    remark: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

// Indexes for performance (serialNumber unique constraint is in schema)
meterSchema.index({ statusId: 1 });
meterSchema.index({ modelId: 1 });
meterSchema.index({ discoId: 1 });
meterSchema.index({ batchId: 1 });
meterSchema.index({ createdAt: -1 }); // For sorting by date

// Compound indexes for common filter combinations (Performance Optimization)
meterSchema.index({ statusId: 1, discoId: 1 });
meterSchema.index({ modelId: 1, batchId: 1 });
meterSchema.index({ serialNumber: 1 }, { unique: true });

export const Meter =
  mongoose.models.Meter || mongoose.model<IMeter>("Meter", meterSchema);
