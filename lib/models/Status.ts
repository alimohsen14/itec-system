import mongoose, { Schema, Document } from "mongoose";

export interface IStatus extends Document {
  name: string;
  label: string;
  createdAt: Date;
  updatedAt: Date;
}

const statusSchema = new Schema<IStatus>(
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

export const Status =
  mongoose.models.Status || mongoose.model<IStatus>("Status", statusSchema);
