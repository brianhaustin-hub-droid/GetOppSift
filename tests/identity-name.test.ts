import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeName, compareNames } from '../server/services/identity/nameNormalization';

describe('identity name normalization', () => {
  it('strips accents', () => {
    assert.equal(normalizeName('José García'), 'jose garcia');
  });
  it('exact match', () => {
    const r = compareNames('Anna Maria Eriksson', 'ANNA MARIA ERIKSSON');
    assert.equal(r.match, true);
    assert.equal(r.score, 1);
  });
  it('tolerant to ordering', () => {
    const r = compareNames('García José', 'Jose Garcia');
    assert.equal(r.match, true);
  });
  it('rejects clear mismatch', () => {
    const r = compareNames('John Smith', 'Jane Doe');
    assert.equal(r.match, false);
  });
});
