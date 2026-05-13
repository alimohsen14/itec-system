import mongoose, { Schema, Document, Types } from "mongoose";

export interface IBatch extends Document {
  batchCode: string;
  discoId: Types.ObjectId;
  mfgYear: number;
  createdAt: Date;
  updatedAt: Date;
}

const batchSchema = new Schema<IBatch>(
  {
    batchCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    discoId: {
      type: Schema.Types.ObjectId,
      ref: "Disco",
      required: true,
    },
    mfgYear: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true }
);

export const Batch =
  mongoose.models.Batch || mongoose.model<IBatch>("Batch", batchSchema);
