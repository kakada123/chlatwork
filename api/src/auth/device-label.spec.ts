import { deviceLabel } from './device-label';

describe('deviceLabel', () => {
  it('names the browser and system without keeping the raw User-Agent', () => {
    const cases: Array<[string, string | null]> = [
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 'Safari on iPhone'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', 'Edge on Windows'],
      ['Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Chrome on Android'],
      ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on Linux'],
      ['curl/8.7.1', null],
      ['', null],
    ];
    for (const [userAgent, label] of cases) expect(deviceLabel(userAgent)).toBe(label);
    expect(deviceLabel(undefined)).toBeNull();
    expect(deviceLabel('x'.repeat(5000))).toBeNull();
  });
});
