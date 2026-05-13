import mongoose, { Schema, Document } from "mongoose";

export interface IONTShipment extends Omit<Document, 'model'> {
  deliveryDate: Date;
  model: string;
  make: string;
  totalCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const ontShipmentSchema = new Schema<IONTShipment>(
  {
    deliveryDate: {
      type: Date,
      required: true,
    },
    model: {
      type: String,
      required: true,
      trim: true,
    },
    make: {
      type: String,
      required: true,
      trim: true,
    },
    totalCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Indexes for performance
ontShipmentSchema.index({ deliveryDate: -1 });
ontShipmentSchema.index({ createdAt: -1 });

export const ONTShipment = mongoose.models.ONTShipment || mongoose.model<IONTShipment>("ONTShipment", ontShipmentSchema);
