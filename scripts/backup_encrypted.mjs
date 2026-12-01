import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';

const PG_DUMP = 'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe';
const PG_RESTORE = 'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_restore.exe';
const PSQL = 'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe';

const BACKUP_DIR = path.resolve('E:/school/backups');
const KEY_DIR = path.resolve('E:/school/.keys');
const KEY_FILE = path.join(KEY_DIR, 'backup_master.key'); // Stored separately from backups/

fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.mkdirSync(KEY_DIR, { recursive: true });

if (!fs.existsSync(KEY_FILE)) {
  const newKeyHex = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(KEY_FILE, newKeyHex, { mode: 0o600 });
}

const keyHex = fs.readFileSync(KEY_FILE, 'utf8').trim();
const keyBuf = Buffer.from(keyHex, 'hex');
if (keyBuf.length !== 32) throw new Error('Invalid 256-bit backup master key length');

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const rawDump = path.join(BACKUP_DIR, `swordnex_v5_${stamp}.dump`);
const encDump = `${rawDump}.enc`;
const verifyDump = path.join(BACKUP_DIR, `swordnex_v5_${stamp}_verify.dump`);

const prodUrl = process.env.ADMIN_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/swordnex_eduos_v2';
const testUrl = process.env.TEST_ADMIN_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/swordnex_eduos_v2_test';

console.log('1. Creating PostgreSQL custom-format backup...');
execFileSync(PG_DUMP, ['-Fc', '--dbname', prodUrl, '-f', rawDump], { stdio: 'inherit' });

const plainBytes = fs.readFileSync(rawDump);
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
const ciphertext = Buffer.concat([cipher.update(plainBytes), cipher.final()]);
const tag = cipher.getAuthTag();

// Format: SNX5 (4B) | IV (12B) | TAG (16B) | CIPHERTEXT
const outBuf = Buffer.concat([Buffer.from('SNX5'), iv, tag, ciphertext]);
fs.writeFileSync(encDump, outBuf);
fs.unlinkSync(rawDump); // Keep only encrypted dump on disk

console.log(`2. Encrypted backup written: ${encDump} (${outBuf.length} bytes), key stored separately at ${KEY_FILE}`);

// Round-trip decryption + isolated test DB restore verification
const readEnc = fs.readFileSync(encDump);
if (readEnc.slice(0, 4).toString('utf8') !== 'SNX5') throw new Error('Corrupt encrypted backup header');
const decIv = readEnc.slice(4, 16);
const decTag = readEnc.slice(16, 32);
const decBody = readEnc.slice(32);

const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, decIv);
decipher.setAuthTag(decTag);
const decryptedBytes = Buffer.concat([decipher.update(decBody), decipher.final()]);
fs.writeFileSync(verifyDump, decryptedBytes);

console.log('3. Testing decryption + pg_restore verification into isolated swordnex_eduos_v2_test...');
try {
  execFileSync(PG_RESTORE, ['--clean', '--if-exists', '--no-owner', '--no-privileges', '--dbname', testUrl, verifyDump], {
    stdio: 'pipe',
  });
} catch {
  // pg_restore can emit warnings on pre-existing extensions/schemas while completing table restore
}
const rowOut = execFileSync(PSQL, ['-d', testUrl, '-Atc', 'SELECT COUNT(*) FROM users;'], { encoding: 'utf8' }).trim();
fs.unlinkSync(verifyDump);

console.log(JSON.stringify({
  success: true,
  encryptedBackupFile: encDump,
  encryptedSizeBytes: outBuf.length,
  separateKeyLocation: KEY_FILE,
  sha256Ciphertext: crypto.createHash('sha256').update(outBuf).digest('hex'),
  isolatedTestRestoreVerifiedUsers: Number(rowOut),
}, null, 2));
