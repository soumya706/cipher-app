import mongoose, { Document, Schema, Types } from "mongoose";

export type SecurityEventType =
  | "login_success"
  | "login_failure"
  | "login_locked"
  | "logout"
  | "token_refresh"
  | "password_change"
  | "twofa_enabled"
  | "twofa_disabled"
  | "twofa_used"
  | "session_revoked"
  | "key_exchange"
  | "message_tampered"
  | "rate_limited"
  | "suspicious_activity"
  | "account_created"
  | "device_added"
  | "device_removed"
  | "self_destruct_triggered";

export interface ISecurityLog extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId;
  event: SecurityEventType;
  ip: string;
  userAgent: string;
  metadata?: Record<string, unknown>;
  severity: "low" | "medium" | "high" | "critical";
  createdAt: Date;
}

const SecurityLogSchema = new Schema<ISecurityLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    event: { type: String, required: true, index: true },
    ip: { type: String, required: true },
    userAgent: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "low",
    },
  },
  { timestamps: true }
);

SecurityLogSchema.index({ userId: 1, createdAt: -1 });
SecurityLogSchema.index({ event: 1, createdAt: -1 });
SecurityLogSchema.index({ severity: 1, createdAt: -1 });
SecurityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const SecurityLog = mongoose.model<ISecurityLog>("SecurityLog", SecurityLogSchema);
