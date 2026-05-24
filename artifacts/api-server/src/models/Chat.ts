import mongoose, { Document, Schema, Types } from "mongoose";

export type ChatType = "direct" | "group";

export interface IChatParticipant {
  userId: Types.ObjectId;
  encryptedSessionKey: string;
  joinedAt: Date;
  leftAt?: Date;
  isAdmin: boolean;
}

export interface IChat extends Document {
  _id: Types.ObjectId;
  type: ChatType;
  name?: string;
  participants: IChatParticipant[];
  lastMessage?: Types.ObjectId;
  lastActivity: Date;
  createdBy: Types.ObjectId;
  encryptedGroupKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ParticipantSchema = new Schema<IChatParticipant>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  encryptedSessionKey: { type: String, required: true },
  joinedAt: { type: Date, default: Date.now },
  leftAt: { type: Date },
  isAdmin: { type: Boolean, default: false },
}, { _id: false });

const ChatSchema = new Schema<IChat>(
  {
    type: { type: String, enum: ["direct", "group"], required: true },
    name: { type: String, maxlength: 100 },
    participants: { type: [ParticipantSchema], required: true },
    lastMessage: { type: Schema.Types.ObjectId, ref: "Message" },
    lastActivity: { type: Date, default: Date.now },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    encryptedGroupKey: { type: String },
  },
  { timestamps: true }
);

ChatSchema.index({ "participants.userId": 1, lastActivity: -1 });
ChatSchema.index({ type: 1, lastActivity: -1 });

export const Chat = mongoose.model<IChat>("Chat", ChatSchema);
