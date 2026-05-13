import mongoose, { Schema, Document } from "mongoose";

export interface IONT extends Document {
  serialNumber: string;
  shipmentId: mongoose.Types.ObjectId;
  activationDate?: Date | null;
  warrantyExpiry?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ontSchema = new Schema<IONT>(
  {
    serialNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    shipmentId: {
      type: Schema.Types.ObjectId,
      ref: "ONTShipment",
      required: true,
    },
    activationDate: {
      type: Date,
      default: null,
    },
    warrantyExpiry: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Indexes
ontSchema.index({ shipmentId: 1 });
ontSchema.index({ createdAt: -1 });

export const ONT = mongoose.models.ONT || mongoose.model<IONT>("ONT", ontSchema);
