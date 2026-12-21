import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { encryptBuffer, decryptBuffer, isEncryptionAvailable } from '../server/services/identity/encryption';

describe('identity encryption', () => {
  it('disabled without key', () => {
    delete process.env.IDENTITY_EVIDENCE_ENCRYPTION_KEY;
    assert.equal(isEncryptionAvailable(), false);
    assert.equal(encryptBuffer(Buffer.from('x')), null);
  });
  it('round-trips with key', () => {
    process.env.IDENTITY_EVIDENCE_ENCRYPTION_KEY = 'a'.repeat(64);
    assert.equal(isEncryptionAvailable(), true);
    const blob = encryptBuffer(Buffer.from('secret id data'))!;
    assert.ok(blob);
    const out = decryptBuffer(blob);
    assert.equal(out?.toString(), 'secret id data');
    delete process.env.IDENTITY_EVIDENCE_ENCRYPTION_KEY;
  });
});
