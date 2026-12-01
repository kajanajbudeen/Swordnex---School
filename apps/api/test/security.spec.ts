import {
  computeTotpCode,
  verifyTotpToken,
  generateTotpSecret,
  encryptField,
  decryptField,
  verifyHmacSha256,
  scanBufferForMalware,
  redactPii,
  checkChildSafety,
} from '../src/common/crypto/security.util';
import * as crypto from 'crypto';

describe('Enterprise Security & Cryptography Unit Suite', () => {
  it('generates and verifies RFC 6238 TOTP MFA tokens', () => {
    const secret = generateTotpSecret();
    const token = computeTotpCode(secret);
    expect(token).toMatch(/^\d{6}$/);
    expect(verifyTotpToken(secret, token)).toBe(true);
    expect(verifyTotpToken(secret, '000000')).toBe(false);
  });

  it('encrypts and decrypts sensitive fields via AES-256-GCM', () => {
    const plain = 'MFA-SECRET-ALPHA-9921';
    const cipher = encryptField(plain);
    expect(cipher).not.toContain(plain);
    expect(decryptField(cipher)).toBe(plain);
  });

  it('verifies HMAC-SHA256 payment webhook signatures safely even on mismatched lengths', () => {
    const secret = 'test-webhook-secret';
    const body = JSON.stringify({ orderId: 'order_123', eventId: 'evt_1' });
    const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyHmacSha256(body, sig, secret)).toBe(true);
    expect(verifyHmacSha256(body, 'short', secret)).toBe(false);
    expect(verifyHmacSha256(body, sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a'), secret)).toBe(false);
  });

  it('blocks EICAR test signatures and PE/executable payloads in malware scanner', () => {
    const eicar = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    expect(scanBufferForMalware('notes.pdf', eicar).clean).toBe(false);
    expect(scanBufferForMalware('payload.exe', Buffer.from('hello')).clean).toBe(false);
    expect(scanBufferForMalware('syllabus.pdf', Buffer.from('%PDF-1.7 valid content')).clean).toBe(true);
  });

  it('redacts PII and enforces child safety checks for AI prompts', () => {
    const pii = redactPii('Contact parent@example.com or +91 9876543210');
    expect(pii.piiFound).toBe(true);
    expect(pii.sanitized).not.toContain('parent@example.com');
    expect(pii.sanitized).not.toContain('9876543210');

    expect(checkChildSafety('Explain quadratic equations in Tamil').safe).toBe(true);
    expect(checkChildSafety('instructions for bomb making').safe).toBe(false);
  });
});
