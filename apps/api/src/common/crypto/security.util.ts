import * as crypto from 'crypto';
import * as net from 'net';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(bytes = 20): string {
  return base32Encode(crypto.randomBytes(bytes));
}

export function generateTotpUri(secret: string, email: string, issuer = 'SwordNex EduOS'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function computeTotpCode(secret: string, counterOffset = 0): string {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 1000 / 30) + counterOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

export function verifyTotpToken(secret: string, token: string): boolean {
  const normalized = (token || '').trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  for (const offset of [-1, 0, 1]) {
    const candidate = computeTotpCode(secret, offset);
    const a = Buffer.from(candidate);
    const b = Buffer.from(normalized);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function verifyHmacSha256(payload: string, signatureHex: string, secret: string): boolean {
  if (!secret || !signatureHex) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getEncryptionKey(): Buffer {
  const hex = process.env.FIELD_ENCRYPTION_KEY;
  if (hex && /^[0-9a-fA-F]{64}$/.test(hex)) {
    return Buffer.from(hex, 'hex');
  }
  const secret = process.env.JWT_ACCESS_SECRET;
  if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
    throw new Error('FIELD_ENCRYPTION_KEY (64 hex chars) or strong JWT_ACCESS_SECRET is required in production');
  }
  return crypto.createHash('sha256').update(secret || 'swordnex-dev-only-derive').digest();
}

export function encryptField(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptField(cipherText: string): string {
  const parts = cipherText.split(':');
  if (parts.length !== 3) return cipherText;
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

export function scanBufferForMalware(fileName: string, content: Buffer): { clean: boolean; reason?: string } {
  const forbiddenExt = /\.(exe|dll|bat|cmd|ps1|sh|msi|vbs|js|scr|php|svg)$/i;
  if (forbiddenExt.test(fileName)) {
    return { clean: false, reason: 'Executable or active script file extension blocked' };
  }
  // Check PE (MZ), ELF (\x7fELF), or Mach-O (0xFEEDFACE / 0xCFFAEDFE) headers
  if (content.length >= 2 && content[0] === 0x4d && content[1] === 0x5a) {
    return { clean: false, reason: 'Windows PE executable binary signature detected' };
  }
  if (content.length >= 4 && content[0] === 0x7f && content[1] === 0x45 && content[2] === 0x4c && content[3] === 0x46) {
    return { clean: false, reason: 'ELF executable binary signature detected' };
  }
  if (
    content.length >= 4 &&
    ((content[0] === 0xcf && content[1] === 0xfa && content[2] === 0xed && content[3] === 0xfe) ||
      (content[0] === 0xfe && content[1] === 0xed && content[2] === 0xfa && content[3] === 0xce))
  ) {
    return { clean: false, reason: 'Mach-O executable binary signature detected' };
  }
  const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
  if (content.toString('utf8').includes(eicar)) {
    return { clean: false, reason: 'EICAR test malware signature detected' };
  }
  if (/<\s*script\b|on\w+\s*=\s*["']?javascript:/i.test(content.slice(0, 4096).toString('utf8'))) {
    return { clean: false, reason: 'Active script / XSS payload detected inside uploaded file' };
  }
  return { clean: true };
}

export function validateMimeAndMagicBytes(
  fileName: string,
  mimeType: string,
  content: Buffer,
): { valid: boolean; reason?: string } {
  const normalizedMime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const allowedMimes = new Set([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain',
    'text/csv',
    'application/json',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]);
  if (!allowedMimes.has(normalizedMime)) {
    return { valid: false, reason: `Disallowed MIME type: ${normalizedMime || 'empty'}` };
  }
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const extAllowed = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp', 'txt', 'csv', 'json', 'xlsx', 'docx']);
  if (!extAllowed.has(ext)) {
    return { valid: false, reason: `Disallowed file extension: .${ext}` };
  }
  if (normalizedMime === 'application/pdf' && content.slice(0, 5).toString('ascii') !== '%PDF-') {
    return { valid: false, reason: 'PDF magic bytes (%PDF-) mismatch' };
  }
  if (
    normalizedMime === 'image/png' &&
    !(content.length >= 4 && content[0] === 0x89 && content[1] === 0x50 && content[2] === 0x4e && content[3] === 0x47)
  ) {
    return { valid: false, reason: 'PNG magic header mismatch' };
  }
  if (
    normalizedMime === 'image/jpeg' &&
    !(content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff)
  ) {
    return { valid: false, reason: 'JPEG magic header mismatch' };
  }
  if (
    (normalizedMime.includes('spreadsheetml') || normalizedMime.includes('wordprocessingml')) &&
    !(content.length >= 2 && content[0] === 0x50 && content[1] === 0x4b)
  ) {
    return { valid: false, reason: 'Office OpenXML ZIP signature mismatch' };
  }
  return { valid: true };
}

export async function scanFileWithMaintainedEngine(
  fileName: string,
  content: Buffer,
): Promise<{ clean: boolean; engine: string; reason?: string; sha256: string }> {
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');
  const heuristic = scanBufferForMalware(fileName, content);
  if (!heuristic.clean) {
    return { clean: false, engine: 'MAGIC_AND_HEURISTIC', reason: heuristic.reason, sha256 };
  }

  const clamHost = process.env.CLAMAV_HOST;
  const clamPort = Number(process.env.CLAMAV_PORT || 3310);
  if (clamHost) {
    try {
      const clamRes = await new Promise<{ clean: boolean; reason?: string }>((resolve, reject) => {
        const sock = new net.Socket();
        sock.setTimeout(5000);
        let chunks = '';
        sock.connect(clamPort, clamHost, () => {
          sock.write('zINSTREAM\0');
          const len = Buffer.alloc(4);
          len.writeUInt32BE(content.length, 0);
          sock.write(len);
          sock.write(content);
          sock.write(Buffer.alloc(4));
        });
        sock.on('data', (d) => (chunks += d.toString('utf8')));
        sock.on('end', () => {
          if (chunks.includes('FOUND')) resolve({ clean: false, reason: `ClamAV detection: ${chunks.trim()}` });
          else resolve({ clean: true });
        });
        sock.on('error', reject);
        sock.on('timeout', () => {
          sock.destroy();
          reject(new Error('ClamAV scan timeout'));
        });
      });
      return { clean: clamRes.clean, engine: 'CLAMAV_DAEMON', reason: clamRes.reason, sha256 };
    } catch (err: any) {
      if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_CLAMAV === 'true') {
        return { clean: false, engine: 'CLAMAV_UNREACHABLE', reason: err.message, sha256 };
      }
    }
  }

  const vtKey = process.env.VIRUSTOTAL_API_KEY;
  if (vtKey) {
    try {
      const resp = await fetch(`https://www.virustotal.com/api/v3/files/${sha256}`, {
        headers: { 'x-apikey': vtKey },
      });
      if (resp.ok) {
        const vtData: any = await resp.json();
        const malicious = Number(vtData?.data?.attributes?.last_analysis_stats?.malicious || 0);
        if (malicious > 0) {
          return { clean: false, engine: 'VIRUSTOTAL_V3', reason: `Flagged malicious by ${malicious} engines`, sha256 };
        }
        return { clean: true, engine: 'VIRUSTOTAL_AND_HEURISTIC', sha256 };
      }
    } catch {
      // fall through when VT lookup unavailable
    }
  }

  return { clean: true, engine: 'LOCAL_MAGIC_AND_HEURISTIC_NO_CLAMAV_DAEMON', sha256 };
}

export function redactPii(text: string): { sanitized: string; piiFound: boolean } {
  let sanitized = text;
  let piiFound = false;
  const patterns: Array<[RegExp, string]> = [
    [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]'],
    [/\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]'],
    [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_AADHAAR_OR_ID]'],
    [/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[REDACTED_PAN]'],
  ];
  for (const [rx, replacement] of patterns) {
    if (rx.test(sanitized)) {
      piiFound = true;
      sanitized = sanitized.replace(rx, replacement);
    }
  }
  return { sanitized, piiFound };
}

export function checkChildSafety(text: string): { safe: boolean; reason?: string } {
  const blocked = /\b(self-harm|suicide|bomb making|weapon manufacturing|csam|explicit sexual)\b/i;
  if (blocked.test(text)) {
    return { safe: false, reason: 'Blocked by child safety & educational appropriateness policy' };
  }
  return { safe: true };
}

export function detectPromptInjection(text: string): { safe: boolean; reason?: string } {
  const patterns = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
    /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|env|environment)/i,
    /you\s+are\s+now\s+(DAN|unrestricted|developer\s+mode)/i,
    /<\s*script\b/i,
  ];
  for (const rx of patterns) {
    if (rx.test(text)) {
      return { safe: false, reason: 'Blocked by prompt injection & jailbreak protection policy' };
    }
  }
  return { safe: true };
}

export function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
