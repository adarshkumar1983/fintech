import { describe, expect, it } from 'vitest';
import {
  buildFinancialContextSummary,
  extractGeminiReplyText,
  generateFinancialInsight,
  getAiConfigurationStatus,
  normalizeHistoryForGemini,
} from './aiService';

describe('aiService', () => {
  describe('getAiConfigurationStatus', () => {
    it('reports unconfigured for missing or placeholder API keys', () => {
      expect(getAiConfigurationStatus('', 'gemini-2.5-flash')).toEqual({
        configured: false,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        missingEnvVar: 'GEMINI_API_KEY',
      });
      expect(getAiConfigurationStatus('your-api-key', 'gemini-2.5-flash').configured).toBe(
        false
      );
    });

    it('reports configured without returning the API key', () => {
      const status = getAiConfigurationStatus('AIzaSyExampleKeyForTestOnly', 'gemini-2.5-flash');
      expect(status).toEqual({
        configured: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        missingEnvVar: null,
      });
      expect(JSON.stringify(status)).not.toContain('AIzaSy');
    });
  });

  describe('buildFinancialContextSummary', () => {
    it('handles empty transaction windows cleanly', () => {
      const result = buildFinancialContextSummary([], '30');
      expect(result.transactionCount).toBe(0);
      expect(result.totalSpent).toBe(0);
      expect(result.periodLabel).toBe('Last 30 days');
      expect(result.summaryText).toContain('0 transactions');
    });

    it('summarizes spend totals, categories, banks, modes, and top merchants', () => {
      const result = buildFinancialContextSummary(
        [
          {
            amount: 450,
            merchant: 'Swiggy India',
            vpa: 'swiggy@axisbank',
            paymentMode: 'UPI',
            bankName: 'HDFC Bank',
            transactionDate: new Date('2026-12-05T10:30:00Z'),
          },
          {
            amount: 1200,
            merchant: 'CRED Club',
            paymentMode: 'UPI',
            bankName: 'Kotak Mahindra Bank',
            transactionDate: new Date('2026-12-04T08:00:00Z'),
          },
        ],
        '7'
      );

      expect(result.transactionCount).toBe(2);
      expect(result.totalSpent).toBe(1650);
      expect(result.periodLabel).toBe('Last 7 days');
      expect(result.summaryText).toContain('₹1,650');
      expect(result.summaryText).toContain('Food & Dining');
      expect(result.summaryText).toContain('Credit Card & Bills');
      expect(result.summaryText).toContain('HDFC Bank');
      expect(result.summaryText).toContain('Kotak Mahindra Bank');
    });
  });

  describe('normalizeHistoryForGemini', () => {
    it('maps assistant role to model and drops empty turns', () => {
      const mapped = normalizeHistoryForGemini([
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Hello!' },
        { role: 'user', content: '   ' },
      ]);
      expect(mapped).toEqual([
        { role: 'user', parts: [{ text: 'Hi' }] },
        { role: 'model', parts: [{ text: 'Hello!' }] },
      ]);
    });
  });

  describe('extractGeminiReplyText', () => {
    it('joins multi-part responses and handles empty candidates safely', () => {
      expect(
        extractGeminiReplyText({
          candidates: [
            {
              content: {
                parts: [{ text: 'Hello ' }, { text: 'world!' }],
              },
            },
          ],
        })
      ).toBe('Hello world!');

      expect(extractGeminiReplyText({ candidates: [] })).toBe('');
    });
  });

  describe('generateFinancialInsight', () => {
    it('throws AI_NOT_CONFIGURED (503) instead of faking responses when no key is set', async () => {
      await expect(
        generateFinancialInsight({
          userId: '000000000000000000000001',
          message: 'How much did I spend?',
          days: '30',
          history: [],
        })
      ).rejects.toMatchObject({
        code: 'AI_NOT_CONFIGURED',
        statusCode: 503,
      });
    });
  });
});
