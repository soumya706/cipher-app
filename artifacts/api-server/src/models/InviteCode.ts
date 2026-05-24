import mongoose, { Document, Schema, Types } from "mongoose";

export interface IInviteCode extends Document {
  _id: Types.ObjectId;
  code: string;
  createdBy: Types.ObjectId;
  expiresAt: Date;
  isUsed: boolean;
  usedBy?: Types.ObjectId;
  usedAt?: Date;
  chatId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const InviteCodeSchema = new Schema<IInviteCode>(
  {
    code: { type: String, required: true, unique: true, maxlength: 6, minlength: 6 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    expiresAt: { type: Date, required: true },
    isUsed: { type: Boolean, default: false },
    usedBy: { type: Schema.Types.ObjectId, ref: "User" },
    usedAt: { type: Date },
    chatId: { type: Schema.Types.ObjectId, ref: "Chat" },
  },
  { timestamps: true }
);

InviteCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
InviteCodeSchema.index({ createdBy: 1, isUsed: 1 });

export const InviteCode = mongoose.model<IInviteCode>("InviteCode", InviteCodeSchema);
