import mongoose, { Document, Schema, Types } from "mongoose";

export interface ISession extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  refreshToken: string;
  deviceId: string;
  deviceName: string;
  userAgent: string;
  ip: string;
  isValid: boolean;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    refreshToken: { type: String, required: true, unique: true, index: true },
    deviceId: { type: String, required: true },
    deviceName: { type: String, required: true },
    userAgent: { type: String, required: true },
    ip: { type: String, required: true },
    isValid: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
SessionSchema.index({ userId: 1, isValid: 1 });

export const Session = mongoose.model<ISession>("Session", SessionSchema);
