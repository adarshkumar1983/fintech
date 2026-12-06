import { describe, expect, it } from 'vitest';
import { categorizeTransaction } from './categorizer';

describe('categorizeTransaction', () => {
  it('categorizes food & grocery merchants', () => {
    expect(categorizeTransaction({ merchant: 'BBNOW', paymentMode: 'UPI' })).toBe(
      'Food & Dining'
    );
    expect(categorizeTransaction({ merchant: 'BREAK POINT' })).toBe('Food & Dining');
    expect(categorizeTransaction({ merchant: 'Swiggy India', paymentMode: 'UPI' })).toBe(
      'Food & Dining'
    );
  });

  it('categorizes credit card bills and subscriptions', () => {
    expect(categorizeTransaction({ merchant: 'CRED Club', paymentMode: 'UPI' })).toBe(
      'Credit Card & Bills'
    );
    expect(
      categorizeTransaction({ merchant: 'Utkarsh SuperCard Repayment' })
    ).toBe('Credit Card & Bills');
    expect(
      categorizeTransaction({ merchant: 'APPLE MEDIA SERVICES', paymentMode: 'UPI' })
    ).toBe('Subscriptions & Digital');
  });

  it('categorizes personal P2P transfers', () => {
    expect(
      categorizeTransaction({ merchant: 'PRINCE KUMAR SINGH', paymentMode: 'UPI' })
    ).toBe('People & P2P Transfers');
    expect(
      categorizeTransaction({ merchant: 'ADARSH KUMAR', paymentMode: 'Bank Transfer' })
    ).toBe('People & P2P Transfers');
    expect(
      categorizeTransaction({ merchant: 'Mahendra Singh', paymentMode: 'UPI' })
    ).toBe('People & P2P Transfers');
  });

  it('categorizes shopping and travel merchants', () => {
    expect(categorizeTransaction({ merchant: 'AMAZON PAY INDIA', paymentMode: 'Card' })).toBe(
      'Shopping & Retail'
    );
    expect(categorizeTransaction({ merchant: 'Uber India', paymentMode: 'UPI' })).toBe(
      'Travel & Fuel'
    );
  });
});
