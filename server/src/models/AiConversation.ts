import mongoose, { Document, Schema, Types } from 'mongoose';

export type AiRole = 'user' | 'assistant';

export interface IAiMessage {
  role: AiRole;
  content: string;
  createdAt: Date;
}

export interface IAiConversation extends Document {
  userId: Types.ObjectId;
  messages: IAiMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const AiMessageSchema = new Schema<IAiMessage>(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const AiConversationSchema = new Schema<IAiConversation>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    messages: {
      type: [AiMessageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const AiConversation = mongoose.model<IAiConversation>(
  'AiConversation',
  AiConversationSchema
);
