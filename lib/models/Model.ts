import mongoose, { Schema, Document } from "mongoose";

export interface IMeterModel extends Document {
  name: string;
  label: string;
  createdAt: Date;
  updatedAt: Date;
}

const modelSchema = new Schema<IMeterModel>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

export const MeterModel =
  mongoose.models.MeterModel || mongoose.model<IMeterModel>("MeterModel", modelSchema);

