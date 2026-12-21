import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseMrz, validateMrz, checkDigit } from '../server/services/identity/mrz';

// ICAO Doc 9303 example passport (synthetic)
const PASSPORT = [
  'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
];

describe('identity MRZ', () => {
  it('checkDigit computes correctly', () => {
    assert.equal(checkDigit('L898902C3'), '6');
  });
  it('parses TD3 passport', () => {
    const f = parseMrz(PASSPORT.join('\n'));
    assert.ok(f);
    assert.equal(f!.format, 'TD3');
    assert.equal(f!.surname, 'ERIKSSON');
    assert.equal(f!.givenNames.join(' '), 'ANNA MARIA');
    assert.equal(f!.documentNumber, 'L898902C3');
    assert.equal(f!.nationality, 'UTO');
    assert.equal(f!.issuingState, 'UTO');
  });
  it('validates ICAO check digits', () => {
    const f = parseMrz(PASSPORT.join('\n'))!;
    const v = validateMrz(f);
    assert.equal(v.checkDigits.documentNumber, true);
    assert.equal(v.checkDigits.dateOfBirth, true);
    assert.equal(v.checkDigits.expiryDate, true);
    assert.equal(v.overallValid, true);
  });
  it('detects bad check digit', () => {
    const bad = [PASSPORT[0], 'L898902C36UTO7408122F1204159ZE184226B<<<<<11'];
    const f = parseMrz(bad.join('\n'))!;
    const v = validateMrz(f);
    assert.equal(v.overallValid, false);
  });
  it('parses TD1', () => {
    const td1 = [
      'I<UTO123456789012345678901234567890',
      '7408122F1204159UTO<<<<<<<<<<<8',
      'ERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<',
    ];
    // lengths 30
    const lines = td1.map((l) => l.slice(0, 30).padEnd(30, '<'));
    const f = parseMrz(lines.join('\n'));
    assert.ok(f);
    assert.equal(f!.format, 'TD1');
  });
});
