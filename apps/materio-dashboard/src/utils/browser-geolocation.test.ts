import { afterEach, describe, expect, it, vi } from 'vitest';

import { BrowserLocationError, getCurrentBrowserPosition } from './browser-geolocation';
import { getAttendanceCheckInErrorMessage } from './attendance-check-in';

afterEach(() => vi.unstubAllGlobals());

describe('Explicit browser location requests', () => {
  it('refuses an insecure context without requesting coordinates', async () => {
    const request = vi.fn();

    vi.stubGlobal('window', { isSecureContext: false });
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: request } });
    await expect(getCurrentBrowserPosition()).rejects.toMatchObject({ code: 4 });
    expect(request).not.toHaveBeenCalled();
    expect(getAttendanceCheckInErrorMessage(new BrowserLocationError(4))).toContain('HTTPS');
  });
  it.each([1, 2, 3])('preserves browser error %s and reports a useful message', async (code) => {
    const request = vi.fn((_success: PositionCallback, error?: PositionErrorCallback | null) =>
      error?.({ code } as GeolocationPositionError),
    );

    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: request } });
    await expect(getCurrentBrowserPosition()).rejects.toMatchObject({ code });
    expect(getAttendanceCheckInErrorMessage(new BrowserLocationError(code))).not.toContain('Internal');
  });
});
