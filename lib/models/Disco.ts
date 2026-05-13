import mongoose, { Schema, Document } from "mongoose";

export interface IDisco extends Document {
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

const discoSchema = new Schema<IDisco>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
  },
  { timestamps: true }
);

export const Disco =
  mongoose.models.Disco || mongoose.model<IDisco>("Disco", discoSchema);
