import mongoose, { Document, Schema, Types } from "mongoose";

export type MessageStatus = "sent" | "delivered" | "read";
export type MessageType = "text" | "file" | "system";

export interface IReadReceipt {
  userId: Types.ObjectId;
  readAt: Date;
}

export interface IMessage extends Document {
  _id: Types.ObjectId;
  chatId: Types.ObjectId;
  senderId: Types.ObjectId;
  receiverId?: Types.ObjectId;
  encryptedMessage: string;
  iv: string;
  messageHash: string;
  messageType: MessageType;
  status: MessageStatus;
  readReceipts: IReadReceipt[];
  replyTo?: Types.ObjectId;
  selfDestructAt?: Date;
  isDeleted: boolean;
  deletedAt?: Date;
  fileMetadata?: {
    filename: string;
    mimeType: string;
    size: number;
    encryptedUrl: string;
  };
  nonce: string;
  timestamp: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReadReceiptSchema = new Schema<IReadReceipt>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  readAt: { type: Date, default: Date.now },
}, { _id: false });

const MessageSchema = new Schema<IMessage>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: "Chat", required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiverId: { type: Schema.Types.ObjectId, ref: "User" },
    encryptedMessage: { type: String, required: true },
    iv: { type: String, required: true },
    messageHash: { type: String, required: true },
    messageType: { type: String, enum: ["text", "file", "system"], default: "text" },
    status: { type: String, enum: ["sent", "delivered", "read"], default: "sent" },
    readReceipts: { type: [ReadReceiptSchema], default: [] },
    replyTo: { type: Schema.Types.ObjectId, ref: "Message" },
    selfDestructAt: { type: Date },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    fileMetadata: {
      filename: String,
      mimeType: String,
      size: Number,
      encryptedUrl: String,
    },
    nonce: { type: String, required: true, unique: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

MessageSchema.index({ chatId: 1, timestamp: -1 });
MessageSchema.index({ senderId: 1, timestamp: -1 });
MessageSchema.index({ selfDestructAt: 1 }, { expireAfterSeconds: 0, sparse: true });
MessageSchema.index({ nonce: 1 });  

export const Message = mongoose.model<IMessage>("Message", MessageSchema);
