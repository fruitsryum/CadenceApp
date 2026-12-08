// Pins the vendored decode-uri-component (see index.js) and that expo-router's
// query-string 7 actually loads it, not the vulnerable 0.2.2 (REVIEW.md K6).
const path = require('path');
const fs = require('fs');

const decode = require('decode-uri-component');
const queryString = require('query-string');

describe('vendored decode-uri-component', () => {
  it('is the copy in this folder, as query-string resolves it', () => {
    const fromQueryString = require.resolve('decode-uri-component', {
      paths: [path.dirname(require.resolve('query-string'))],
    });
    expect(fs.realpathSync(fromQueryString)).toBe(fs.realpathSync(path.join(__dirname, 'index.js')));
  });

  it('decodes valid input like decodeURIComponent', () => {
    expect(decode('st%C3%A5le')).toBe('ståle');
    expect(decode('%25')).toBe('%');
    expect(decode('a+b')).toBe('a+b');
  });

  it('keeps malformed sequences literal instead of throwing', () => {
    expect(decode('%')).toBe('%');
    expect(decode('%E0%A4%A')).toBe('%E0%A4%A');
    expect(decode('%C3%A5%')).toBe('å%');
    expect(decode('%FE%FF')).toBe('��');
  });

  it('rejects a non-string', () => {
    expect(() => decode(42)).toThrow(TypeError);
  });

  // 0.2.2 took about 7 s on 500 repetitions and 33 s on 1000 (measured 8 Dec);
  // the fixed decoder is linear, so 50 000 finishes well inside Jest's 5 s timeout.
  it('decodes a long run of malformed bytes in linear time', () => {
    const hostile = '%E0'.repeat(50_000) + '%';
    expect(decode(hostile)).toBe(hostile);
    expect(queryString.parse(`?q=${hostile}`).q).toBe(hostile);
  });
});
