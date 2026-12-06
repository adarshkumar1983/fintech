import mongoose, { Document, Schema } from 'mongoose';

export interface LastSmsWebhookInfo {
  receivedAt: Date;
  status: string;
  message: string;
  sender?: string;
  preview?: string;
}

export interface IUser extends Document {
  googleId: string;
  email: string;
  name: string;
  picture?: string;
  accessToken: string;
  refreshToken?: string;
  tokenExpiry?: Date;
  needsReauth: boolean;
  lastSyncedAt: Date | null;
  smsIngestToken?: string;
  smsIngestTokenHash?: string;
  lastSmsWebhook?: LastSmsWebhookInfo;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    googleId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    picture: {
      type: String,
    },
    accessToken: {
      type: String,
      required: true,
    },
    refreshToken: {
      type: String,
    },
    tokenExpiry: {
      type: Date,
    },
    needsReauth: {
      type: Boolean,
      default: false,
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    smsIngestToken: {
      type: String,
    },
    smsIngestTokenHash: {
      type: String,
      unique: true,
      sparse: true,
    },
    lastSmsWebhook: {
      receivedAt: { type: Date },
      status: { type: String },
      message: { type: String },
      sender: { type: String },
      preview: { type: String },
    },
  },
  {
    timestamps: true,
  }
);

export const User = mongoose.model<IUser>('User', UserSchema);
