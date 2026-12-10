import { describe, expect, it } from 'vitest';
import {
  extractAmount,
  extractUtrNumber,
  parseBankEmail,
  stripHtml,
} from './emailParser';

describe('emailParser', () => {
  describe('HDFC Bank formats', () => {
    it('parses HDFC UPI debit alert email', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-hdfc-upi-1',
        from: 'HDFC Bank InstaAlerts <alerts@hdfcbank.net>',
        subject: 'Alert: Update on your HDFC Bank Account',
        body: 'Dear Customer, Rs. 1,450.50 has been debited from account **4821 to VPA swiggy@axisbank Swiggy India on 12-11-26. Your UPI transaction reference number is 431712345678.',
        internalDateMs: 1731400000000,
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(1450.5);
      expect(result.transaction.bankName).toBe('HDFC Bank');
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.vpa).toBe('swiggy@axisbank');
      expect(result.transaction.merchant).toBe('Swiggy India');
      expect(result.transaction.utrNumber).toBe('431712345678');
      expect(result.transaction.accountLast4).toBe('4821');
      expect(result.transaction.transactionType).toBe('DEBIT');
    });

    it('parses HDFC Credit/Debit Card HTML alert email', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-hdfc-card-1',
        from: 'alerts@hdfcbank.net',
        subject: 'HDFC Bank Credit Card Transaction Alert',
        body: '<html><body><p>Dear Cardmember,</p><p>Thank you for using your HDFC Bank Credit Card ending <strong>9012</strong> for <strong>&#8377;2,999.00</strong> at <strong>AMAZON PAY INDIA</strong> on 15-11-26.</p></body></html>',
        isHtml: true,
        internalDateMs: 1731650000000,
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(2999);
      expect(result.transaction.bankName).toBe('HDFC Bank');
      expect(result.transaction.paymentMode).toBe('Card');
      expect(result.transaction.merchant).toBe('AMAZON PAY INDIA');
      expect(result.transaction.accountLast4).toBe('9012');
    });
  });

  describe('ICICI Bank formats', () => {
    it('parses ICICI Bank UPI alert with Info slash format', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-icici-upi-1',
        from: 'ICICI Bank <credit_cards@icicibank.com>',
        subject: 'Transaction alert for your ICICI Bank Account',
        body: 'Dear Customer, Your ICICI Bank Acct XX7712 is debited with INR 349.00 on 18-Nov-26. Info: UPI/432298765432/Zomato. Call 18002662 if not done by you.',
        internalDateMs: 1731900000000,
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(349);
      expect(result.transaction.bankName).toBe('ICICI Bank');
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.utrNumber).toBe('432298765432');
      expect(result.transaction.merchant).toBe('Zomato');
      expect(result.transaction.accountLast4).toBe('7712');
    });

    it('parses ICICI Bank card spent alert', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-icici-card-1',
        from: 'alerts@icicibank.com',
        subject: 'ICICI Bank Credit Card Alert',
        body: 'INR 1,240.75 spent using ICICI Bank Credit Card XX3344 on 19-Nov-26 at FLIPKART PAYMENTS.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(1240.75);
      expect(result.transaction.bankName).toBe('ICICI Bank');
      expect(result.transaction.paymentMode).toBe('Card');
      expect(result.transaction.merchant).toBe('FLIPKART PAYMENTS');
    });
  });

  describe('SBI formats', () => {
    it('parses SBI UPI debit alert email', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-sbi-upi-1',
        from: 'SBI Alerts <alerts@sbi.co.in>',
        subject: 'SBI Debit Alert',
        body: 'Dear SBI User, your A/c X5589-debited by Rs 820.00 on 20Nov26 transfer to BigBasket Ref No 432511223344. If not done by you, report immediately.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(820);
      expect(result.transaction.bankName).toBe('SBI');
      expect(result.transaction.merchant).toBe('BigBasket');
      expect(result.transaction.utrNumber).toBe('432511223344');
      expect(result.transaction.accountLast4).toBe('5589');
    });

    it('parses SBI debit alert mentioning credited to receiver UPI', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-sbi-upi-2',
        from: 'onlinesbi@sbi.co.in',
        subject: 'UPI Transaction Alert',
        body: 'Your A/c X5589 is debited for Rs.250.00 on 21-11-26 and credited to VPA chai@ybl (UPI Ref no 432699887766).',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(250);
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.vpa).toBe('chai@ybl');
      expect(result.transaction.utrNumber).toBe('432699887766');
    });
  });

  describe('Axis Bank formats', () => {
    it('parses Axis Bank UPI P2M debit alert email', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-axis-upi-1',
        from: 'Axis Bank Alerts <alerts@axisbank.com>',
        subject: 'Debit Notification from Axis Bank',
        body: 'INR 675.25 has been debited from A/c no. XX9104 on 22-11-26 towards UPI/P2M/432744556677/Uber India. Avl Bal INR 24,100.00.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(675.25);
      expect(result.transaction.bankName).toBe('Axis Bank');
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.utrNumber).toBe('432744556677');
      expect(result.transaction.merchant).toBe('Uber India');
      expect(result.transaction.accountLast4).toBe('9104');
    });

    it('parses Axis Bank NEFT transfer alert', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-axis-neft-1',
        from: 'alerts@axisbank.com',
        subject: 'Axis Bank NEFT Alert',
        body: 'Rs 15,000 has been debited from your Axis Bank account ending 9104 towards Landlord Rent via NEFT UTR AXBK24327123456.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.amount).toBe(15000);
      expect(result.transaction.paymentMode).toBe('NEFT/IMPS');
      expect(result.transaction.merchant).toBe('Landlord Rent');
      expect(result.transaction.utrNumber).toBe('AXBK24327123456');
    });
  });

  describe('Additional Indian banks', () => {
    it('identifies Bank of Baroda, PNB, Federal Bank, AU SFB, and Airtel Payments Bank', () => {
      const bob = parseBankEmail({
        gmailMessageId: 'msg-bob-1',
        from: 'alerts@bankofbaroda.co.in',
        subject: 'BOB Debit Alert',
        body: 'Rs. 420.00 debited from your A/c XX1122 to VPA coffee@okicici on 23-11-26. Ref No 432811223344.',
      });
      expect(bob.status).toBe('PARSED');
      if (bob.status === 'PARSED') {
        expect(bob.transaction.bankName).toBe('Bank of Baroda');
      }

      const pnb = parseBankEmail({
        gmailMessageId: 'msg-pnb-1',
        from: 'pnbalerts@pnb.co.in',
        subject: 'PNB Transaction Alert',
        body: 'INR 1,200.00 has been debited from A/c XX4455 at DMART on 23-11-26.',
      });
      expect(pnb.status).toBe('PARSED');
      if (pnb.status === 'PARSED') {
        expect(pnb.transaction.bankName).toBe('Punjab National Bank');
      }

      const federal = parseBankEmail({
        gmailMessageId: 'msg-fed-1',
        from: 'alerts@federalbank.co.in',
        subject: 'Federal Bank Debit Alert',
        body: 'Rs 750 debited from A/c XX8899 towards UPI/432899001122/Swiggy.',
      });
      expect(federal.status).toBe('PARSED');
      if (federal.status === 'PARSED') {
        expect(federal.transaction.bankName).toBe('Federal Bank');
      }

      const au = parseBankEmail({
        gmailMessageId: 'msg-au-1',
        from: 'alerts@aubank.in',
        subject: 'AU Bank Alert',
        body: 'INR 310.00 spent on your AU Bank Debit Card XX3322 at BookMyShow.',
      });
      expect(au.status).toBe('PARSED');
      if (au.status === 'PARSED') {
        expect(au.transaction.bankName).toBe('AU Small Finance Bank');
      }
    });
  });

  describe('Indian Bank SMS formats (Android & iOS)', () => {
    it('parses HDFC urgent P2P UPI SMS format', () => {
      const result = parseBankEmail({
        gmailMessageId: 'sms-hdfc-1',
        from: 'AD-HDFCBK',
        subject: 'Bank SMS Alert',
        body: 'Sent Rs.1500.00 From HDFC Bank A/C *4821 To Rahul Kumar On 01/12/26 Ref 433512345678 Not You? Call 18002586161',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;
      expect(result.transaction.amount).toBe(1500);
      expect(result.transaction.bankName).toBe('HDFC Bank');
      expect(result.transaction.merchant).toBe('Rahul Kumar');
      expect(result.transaction.utrNumber).toBe('433512345678');
      expect(result.transaction.accountLast4).toBe('4821');
    });

    it('parses ICICI UPI SMS with semicolon credited and UPI:UTR', () => {
      const result = parseBankEmail({
        gmailMessageId: 'sms-icici-1',
        from: 'VK-ICICIB',
        subject: 'Bank SMS Alert',
        body: 'ICICI Bank Acct XX7712 debited for Rs 500.00 on 01-Dec-26; RAHUL VERMA credited. UPI:433598765432.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;
      expect(result.transaction.amount).toBe(500);
      expect(result.transaction.bankName).toBe('ICICI Bank');
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.merchant).toBe('RAHUL VERMA');
      expect(result.transaction.utrNumber).toBe('433598765432');
    });

    it('parses SBI UPI SMS without Rs prefix', () => {
      const result = parseBankEmail({
        gmailMessageId: 'sms-sbi-1',
        from: 'JX-SBIINB',
        subject: 'Bank SMS Alert',
        body: 'Dear UPI user A/C X5589 debited by 250.00 on date 01Dec26 trf to ZOMATO Refno 433511223344.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;
      expect(result.transaction.amount).toBe(250);
      expect(result.transaction.bankName).toBe('SBI');
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.merchant).toBe('ZOMATO');
      expect(result.transaction.utrNumber).toBe('433511223344');
    });

    it('parses HSBCIN-S DLT SMS header and common HSBC India debit formats', () => {
      const upiAlert = parseBankEmail({
        gmailMessageId: 'sms-hsbc-1',
        from: 'HSBCIN-S',
        subject: 'Bank SMS Alert',
        body: 'Your HSBC A/c XX4321 has been debited with INR 890.00 on 03-12-26 towards UPI/433712345678/Blinkit.',
      });

      expect(upiAlert.status).toBe('PARSED');
      if (upiAlert.status === 'PARSED') {
        expect(upiAlert.transaction.amount).toBe(890);
        expect(upiAlert.transaction.bankName).toBe('HSBC India');
        expect(upiAlert.transaction.paymentMode).toBe('UPI');
        expect(upiAlert.transaction.merchant).toBe('Blinkit');
        expect(upiAlert.transaction.utrNumber).toBe('433712345678');
      }

      const cardUsedAlert = parseBankEmail({
        gmailMessageId: 'sms-hsbc-2',
        from: 'HSBCIN-S',
        subject: 'Bank SMS Alert',
        body: 'Your HSBC India Credit Card ending 1234 is used for INR 1,250.00 at SWIGGY on 03-12-26.',
      });
      expect(cardUsedAlert.status).toBe('PARSED');
      if (cardUsedAlert.status === 'PARSED') {
        expect(cardUsedAlert.transaction.amount).toBe(1250);
        expect(cardUsedAlert.transaction.bankName).toBe('HSBC India');
        expect(cardUsedAlert.transaction.paymentMode).toBe('Card');
        expect(cardUsedAlert.transaction.merchant).toBe('SWIGGY');
      }

      const upiPaymentAlert = parseBankEmail({
        gmailMessageId: 'sms-hsbc-3',
        from: 'HSBCIN-S',
        subject: 'Bank SMS Alert',
        body: 'HSBC: You have made a UPI payment of INR 500.00 from A/c XXXXXX1234 to Rahul on 03-12-26. Ref 433712345679.',
      });
      expect(upiPaymentAlert.status).toBe('PARSED');
      if (upiPaymentAlert.status === 'PARSED') {
        expect(upiPaymentAlert.transaction.amount).toBe(500);
        expect(upiPaymentAlert.transaction.bankName).toBe('HSBC India');
        expect(upiPaymentAlert.transaction.paymentMode).toBe('UPI');
        expect(upiPaymentAlert.transaction.merchant).toBe('Rahul');
        expect(upiPaymentAlert.transaction.utrNumber).toBe('433712345679');
      }

      const paidFromAlert = parseBankEmail({
        gmailMessageId: 'sms-hsbc-4',
        from: 'HSBCIN-S',
        subject: 'Bank SMS Alert',
        body: 'INR 25.00 is paid from HSBC account XXXXXX0006 to BREAK POINT on 03-Dec-26 with ref 670383110667. If this is not done by you, call 18002673456 to report.',
      });
      expect(paidFromAlert.status).toBe('PARSED');
      if (paidFromAlert.status === 'PARSED') {
        expect(paidFromAlert.transaction.amount).toBe(25);
        expect(paidFromAlert.transaction.bankName).toBe('HSBC India');
        expect(paidFromAlert.transaction.merchant).toBe('BREAK POINT');
        expect(paidFromAlert.transaction.accountLast4).toBe('0006');
        expect(paidFromAlert.transaction.utrNumber).toBe('670383110667');
      }

      const hsbcToOtherBank = parseBankEmail({
        gmailMessageId: 'sms-hsbc-5',
        from: 'SMS Alert',
        subject: 'Bank SMS Alert',
        body: 'INR 2000.00 is paid from HSBC account XXXXXX0006 to Utkarsh Small Finance Bank on 03-Dec-26 with ref 670382512841.',
      });
      expect(hsbcToOtherBank.status).toBe('PARSED');
      if (hsbcToOtherBank.status === 'PARSED') {
        expect(hsbcToOtherBank.transaction.bankName).toBe('HSBC India');
        expect(hsbcToOtherBank.transaction.amount).toBe(2000);
      }
    });

    it('ignores pending UPI collect requests ("will be debited on approving")', () => {
      const collectRequest = parseBankEmail({
        gmailMessageId: 'sms-collect-1',
        from: 'SMS Alert',
        subject: 'Bank SMS Alert',
        body: 'Nykaa has requested money on SuperMoney. On approving the request, Rs1517.00 will be debited from your account : https://super.money/homepage',
      });
      expect(collectRequest).toEqual({ status: 'IGNORED', reason: 'NON_TRANSACTION' });
    });
  });

  describe('Strict filtering & helpers', () => {
    it('ignores OTP emails', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-otp-1',
        from: 'alerts@hdfcbank.net',
        subject: 'One Time Password for your transaction',
        body: '482910 is your OTP for transaction of Rs. 1,999.00 at Flipkart. Do not share this OTP.',
      });

      expect(result).toEqual({ status: 'IGNORED', reason: 'OTP' });
    });

    it('ignores credit alert emails', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-credit-1',
        from: 'alerts@icicibank.com',
        subject: 'Credit Alert',
        body: 'Dear Customer, your ICICI Bank Account XX1234 has been credited with INR 50,000.00 on 01-Nov-26.',
      });

      expect(result).toEqual({ status: 'IGNORED', reason: 'CREDIT_ALERT' });
    });

    it('ignores promotional emails', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-promo-1',
        from: 'offers@axisbank.com',
        subject: 'Exclusive offer on UPI & Credit Card spends',
        body: 'Apply now for a pre-approved credit limit increase and win rewards on UPI payments!',
      });

      expect(result).toEqual({ status: 'IGNORED', reason: 'PROMOTIONAL' });
    });

    it('ignores credit card reward/limit promos even when they mention "spent"', () => {
      const kotakPromo = parseBankEmail({
        gmailMessageId: 'msg-promo-kotak',
        from: 'cards@kotak.com',
        subject: 'No conditions! Up to 8 reward points on every ₹150 spent',
        body: 'Limit: ₹75000 | With your pre-approved Kotak League Credit Card. At the sole discretion of Kotak Mahindra Bank Limited.',
      });
      expect(kotakPromo).toEqual({ status: 'IGNORED', reason: 'PROMOTIONAL' });

      const axisPromo = parseBankEmail({
        gmailMessageId: 'msg-promo-axis',
        from: 'offers@axisbank.com',
        subject: 'Your AxisBank LIC Credit Card can be approved.',
        body: 'Earn 1 Reward point for every ₹100 spent fuel surcharge 1% off waiver on fuel purchases.',
      });
      expect(axisPromo).toEqual({ status: 'IGNORED', reason: 'PROMOTIONAL' });

      const newsletter = parseBankEmail({
        gmailMessageId: 'msg-news-1',
        from: 'digest@finshots.in',
        subject: "Rs 147 deducted from your SBI account? Here's why: State Bank of India",
        body: "Rs 147 deducted from your SBI account? Here's why: State Bank of India. If you find this email in Spam Please Mark as not spam.",
      });
      expect(newsletter).toEqual({ status: 'IGNORED', reason: 'PROMOTIONAL' });
    });

    it('flags debit emails missing a valid amount as UNPARSED without throwing', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-unparsed-1',
        from: 'alerts@sbi.co.in',
        subject: 'Account debited',
        body: 'Your account has been debited today. Check netbanking for details.',
      });

      expect(result.status).toBe('UNPARSED');
    });

    it('extracts amounts across Rs., Rs, INR, and ₹ formats', () => {
      expect(extractAmount('Debited Rs. 1,450.50')).toBe(1450.5);
      expect(extractAmount('Spent Rs 99')).toBe(99);
      expect(extractAmount('Deducted INR 1,00,250.75')).toBe(100250.75);
      expect(extractAmount('Paid ₹499.00')).toBe(499);
    });

    it('extracts 12-digit UTR numbers', () => {
      expect(extractUtrNumber('UPI Ref No: 412345678901')).toBe('412345678901');
      expect(extractUtrNumber('UTR 500012345678')).toBe('500012345678');
    });

    it('strips HTML tags and decodes entities cleanly', () => {
      const plain = stripHtml(
        '<div><style>.x{color:red}</style><p>Rs.&nbsp;500 &amp; &#8377;200</p></div>'
      );
      expect(plain).toBe('Rs. 500 & ₹200');
    });

    it('parses ICICI hyphenated UPI Info strings without falling back to Customer', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-icici-hyphen-1',
        from: 'credit_cards@icicibank.com',
        subject: 'Transaction alert for your ICICI Bank Account',
        body: 'Dear Customer, Your ICICI Bank Acct XX7712 is debited with INR 180.00 on 04-Dec-26. Info: UPI-699003578740-TANDOORI CHAI. For queries write to customercare@icicibank.com.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.bankName).toBe('ICICI Bank');
      expect(result.transaction.paymentMode).toBe('UPI');
      expect(result.transaction.utrNumber).toBe('699003578740');
      expect(result.transaction.merchant).toBe('TANDOORI CHAI');
      expect(result.transaction.vpa).toBeUndefined();
    });

    it('does not treat bank support email addresses as UPI VPAs or "customer" as merchant', () => {
      const result = parseBankEmail({
        gmailMessageId: 'msg-support-email-1',
        from: 'alerts@hdfcbank.net',
        subject: 'Account debited',
        body: 'Dear Customer, Rs. 500.00 debited from HDFC Bank A/C **4821 on 05-12-26. Write to support@hdfcbank.com if not done by you.',
      });

      expect(result.status).toBe('PARSED');
      if (result.status !== 'PARSED') return;

      expect(result.transaction.vpa).toBeUndefined();
      expect(result.transaction.merchant).toBe('Unknown Merchant');
    });

    it('ignores scheduled UPI AutoPay reminders and mandate revocations', () => {
      const scheduledSms = parseBankEmail({
        gmailMessageId: 'msg-hsbc-autopay-sched',
        from: 'HSBC',
        subject: 'Bank SMS Alert',
        body: 'Dear Customer, Your HSBC UPI AutoPay for 199.00 towards APPLE MEDIA SERVICES is scheduled on 12/12/2026. Please ensure sufficient balance in your account. Ref no 01a247b4aefd73d1ae86961420f03986@superyes.',
      });
      expect(scheduledSms).toEqual({ status: 'IGNORED', reason: 'NON_TRANSACTION' });

      const scheduledWithPaymentWord = parseBankEmail({
        gmailMessageId: 'msg-hsbc-autopay-sched-2',
        from: 'alerts@hsbc.co.in',
        subject: 'UPI AutoPay Reminder',
        body: 'Dear Customer, Your HSBC UPI AutoPay payment of Rs. 199.00 towards APPLE MEDIA SERVICES is scheduled on 12/12/2026. Please ensure sufficient balance in your account.',
      });
      expect(scheduledWithPaymentWord).toEqual({
        status: 'IGNORED',
        reason: 'NON_TRANSACTION',
      });

      const revocationSms = parseBankEmail({
        gmailMessageId: 'msg-hsbc-autopay-revoke',
        from: 'HSBC',
        subject: 'Bank SMS Alert',
        body: 'Dear Customer, Your HSBC UPI AutoPay Mandate revokation is successfully processed towards APPLE MEDIA SERVICES. Ref no 01a247b4aefd73d1ae86961420f03986@superyes.',
      });
      expect(revocationSms).toEqual({ status: 'IGNORED', reason: 'NON_TRANSACTION' });
    });
  });
});
