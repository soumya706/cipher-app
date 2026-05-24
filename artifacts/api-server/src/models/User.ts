import mongoose, { Document, Schema, Types } from "mongoose";
import bcrypt from "bcryptjs";
import { BCRYPT_SALT_ROUNDS } from "../config/constants";

export interface IDevice {
  deviceId: string;
  deviceName: string;
  userAgent: string;
  ip: string;
  lastSeen: Date;
  trustedAt: Date;
}

export interface IUser extends Document {
  googleId?: string;
  authProvider: "local" | "google";
  _id: Types.ObjectId;
  username: string;
  email: string;
  passwordHash: string;
  displayName: string;
  avatar?: string;
  publicKey: string;
  encryptedPrivateKey: string;
  keyIv: string;
  isOnline: boolean;
  lastSeen: Date;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  backupCodes: string[];
  devices: IDevice[];
  loginAttempts: number;
  lockUntil?: Date;
  isVerified: boolean;
  verificationToken?: string;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
  isLocked(): boolean;
}

const DeviceSchema = new Schema<IDevice>({
  deviceId: { type: String, required: true },
  deviceName: { type: String, required: true },
  userAgent: { type: String, required: true },
  ip: { type: String, required: true },
  lastSeen: { type: Date, default: Date.now },
  trustedAt: { type: Date, default: Date.now },
}, { _id: false });

const UserSchema = new Schema<IUser>(
  {
    googleId: { type: String, sparse: true, unique: true, select: false },
    authProvider: { type: String, enum: ["local", "google"], default: "local" },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_]+$/,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: false, select: false },
    displayName: { type: String, required: true, maxlength: 50 },
    avatar: { type: String },
    publicKey: { type: String, required: false },
    encryptedPrivateKey: { type: String, required: false, select: false },
    keyIv: { type: String, required: false, select: false },
    isOnline: { type: Boolean, default: false },
    lastSeen: { type: Date, default: Date.now },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false },
    backupCodes: { type: [String], select: false, default: [] },
    devices: { type: [DeviceSchema], default: [], select: false },
    loginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    isVerified: { type: Boolean, default: false },
    verificationToken: { type: String, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

UserSchema.methods.comparePassword = async function (candidate: string): Promise<boolean> {
  if (!this.passwordHash) return false; // Google OAuth users have no password
  return bcrypt.compare(candidate, this.passwordHash);
};

UserSchema.methods.isLocked = function (): boolean {
  return !!(this.lockUntil && this.lockUntil > new Date());
};

UserSchema.pre("save", async function () {
  if (!this.isModified("passwordHash")) return;
  if (!this.passwordHash.startsWith("$2")) {
    this.passwordHash = await bcrypt.hash(this.passwordHash, BCRYPT_SALT_ROUNDS);
  }
});

UserSchema.index({ isOnline: 1 });

export const User = mongoose.model<IUser>("User", UserSchema);
