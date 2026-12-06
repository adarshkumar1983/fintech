import { describe, expect, it } from 'vitest';
import { decryptToken, encryptToken } from './crypto';

const TEST_KEY =
  'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

describe('crypto token encryption (aes-256-gcm)', () => {
  it('encrypts and decrypts OAuth tokens accurately', () => {
    const original = 'ya29.a0AfH6SMBxTestAccessToken123456';
    const encrypted = encryptToken(original, TEST_KEY);

    expect(encrypted).not.toBe(original);
    expect(encrypted.split(':')).toHaveLength(3);

    const decrypted = decryptToken(encrypted, TEST_KEY);
    expect(decrypted).toBe(original);
  });

  it('produces unique ciphertexts for the same plaintext due to random IV', () => {
    const token = '1//0gRefreshTokenExample';
    const enc1 = encryptToken(token, TEST_KEY);
    const enc2 = encryptToken(token, TEST_KEY);

    expect(enc1).not.toBe(enc2);
    expect(decryptToken(enc1, TEST_KEY)).toBe(token);
    expect(decryptToken(enc2, TEST_KEY)).toBe(token);
  });

  it('throws when ciphertext is tampered with', () => {
    const encrypted = encryptToken('secret-token', TEST_KEY);
    const parts = encrypted.split(':');
    const tampered = `${parts[0]}:${parts[1]}:00${parts[2]?.slice(2)}`;

    expect(() => decryptToken(tampered, TEST_KEY)).toThrow();
  });
});
