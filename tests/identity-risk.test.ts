import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assessRisk } from '../server/services/identity/riskEngine';

describe('identity risk engine', () => {
  it('unavailable checks remain unavailable not pass', () => {
    const r = assessRisk({ documentProfileSupported: true, mrzAvailable: false });
    const sig = r.signals.find((s) => s.signal === 'issuer_signature_verified');
    assert.equal(sig?.result, 'unavailable');
    const nfc = r.signals.find((s) => s.signal === 'nfc_chip_authenticated');
    assert.equal(nfc?.result, 'unavailable');
  });
  it('never returns low_risk automatically', () => {
    const r = assessRisk({ documentProfileSupported: true, mrzAvailable: true, mrzValid: true, nameConsistent: true, imageQualitySufficient: true });
    assert.notEqual(r.outcome, 'low_risk');
  });
  it('technical failure distinct from fraud', () => {
    const r = assessRisk({ documentProfileSupported: true, technicalFailures: ['ocr_crash'] });
    assert.equal(r.outcome, 'technical_failure');
  });
  it('duplicate signal requires review', () => {
    const r = assessRisk({ documentProfileSupported: true, duplicateIdentitySignal: true });
    assert.equal(r.requiresHumanReview, true);
  });
});
