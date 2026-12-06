import mongoose, { Document, Schema, Types } from 'mongoose';

export type PaymentMode = 'UPI' | 'Card' | 'NEFT/IMPS' | 'Bank Transfer';
export type TransactionSource = 'GMAIL' | 'SMS_WEBHOOK' | 'SMS_MANUAL';

export interface ITransaction extends Document {
  userId: Types.ObjectId;
  gmailMessageId: string;
  source: TransactionSource;
  amount: number;
  currency: string;
  transactionType: 'DEBIT';
  paymentMode: PaymentMode;
  merchant: string;
  vpa?: string;
  utrNumber?: string;
  bankName: string;
  accountLast4?: string;
  transactionDate: Date;
  rawSubject?: string;
  rawSnippet?: string;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    gmailMessageId: {
      type: String,
      required: true,
    },
    source: {
      type: String,
      enum: ['GMAIL', 'SMS_WEBHOOK', 'SMS_MANUAL'],
      default: 'GMAIL',
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    transactionType: {
      type: String,
      enum: ['DEBIT'],
      default: 'DEBIT',
      required: true,
    },
    paymentMode: {
      type: String,
      enum: ['UPI', 'Card', 'NEFT/IMPS', 'Bank Transfer'],
      required: true,
    },
    merchant: {
      type: String,
      required: true,
      trim: true,
    },
    vpa: {
      type: String,
      trim: true,
    },
    utrNumber: {
      type: String,
      trim: true,
    },
    bankName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    accountLast4: {
      type: String,
      trim: true,
    },
    transactionDate: {
      type: Date,
      required: true,
      index: true,
    },
    rawSubject: {
      type: String,
    },
    rawSnippet: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Ensure each Gmail message is stored at most once per user
TransactionSchema.index({ userId: 1, gmailMessageId: 1 }, { unique: true });

// Ensure each non-empty UTR number is stored at most once per user
TransactionSchema.index(
  { userId: 1, utrNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { utrNumber: { $type: 'string' } },
  }
);

TransactionSchema.index({ userId: 1, transactionDate: -1 });

export const Transaction = mongoose.model<ITransaction>('Transaction', TransactionSchema);
