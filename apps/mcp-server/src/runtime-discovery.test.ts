import { existsSync } from 'node:fs';

import { runtimeSearchRoots } from '@kdenlive-mcp/render-core';
import { probeSearchRoots } from '@kdenlive-mcp/runtime-probe';
import { describe, expect, it } from 'vitest';

import { frei0rFixHint, runtimeFixHint } from './doctor.js';
import { kdenliveDataRoots, kdenliveLutDirectories } from './workspace.js';

const MAC_APP_RESOURCES = '/Applications/Kdenlive.app/Contents/Resources';

describe('runtime discovery parity', () => {
  it.each(['darwin', 'linux', 'win32'] as const)(
    'doctor and renderer search the same roots on %s',
    (platform) => {
      const env = {
        KDENLIVE_ROOT: '/k',
        MLT_ROOT: '/m',
        APPDIR: '/appdir',
        ProgramFiles: 'C:\\Program Files',
        'ProgramFiles(x86)': 'C:\\Program Files (x86)',
        LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local',
      };
      expect(probeSearchRoots(env, platform, '/home/a')).toEqual(
        runtimeSearchRoots(platform, env, '/home/a'),
      );
    },
  );
});

describe('doctor install hints', () => {
  it('points macOS users at Kdenlive.app and Homebrew, never apt', () => {
    for (const id of ['melt', 'ffmpeg', 'ffprobe'] as const) {
      const hint = runtimeFixHint(id, 'darwin');
      expect(hint).toContain('Kdenlive.app');
      expect(hint).not.toMatch(/apt|Snap|Flatpak/u);
    }
    expect(runtimeFixHint('ffmpeg', 'darwin')).toContain('brew install');
    expect(frei0rFixHint('darwin')).not.toContain('apt');
  });

  it('keeps distribution package guidance on Linux', () => {
    expect(runtimeFixHint('melt', 'linux')).toContain('Flatpak');
    expect(frei0rFixHint('linux')).toContain('apt install frei0r-plugins');
  });
});

describe('Kdenlive data roots', () => {
  it('uses Application Support and the app bundle on macOS', () => {
    const roots = kdenliveDataRoots('darwin', '/Users/a');
    expect(roots[0]).toBe('/Users/a/Library/Application Support/kdenlive');
    expect(roots).toContain(MAC_APP_RESOURCES);
    expect(roots.some((root) => root.includes('.local/share'))).toBe(false);
  });

  it('keeps XDG, snap and flatpak roots on Linux', () => {
    const roots = kdenliveDataRoots('linux', '/home/a');
    expect(roots[0]).toBe('/home/a/.local/share/kdenlive');
    expect(roots.some((root) => root.includes('Kdenlive.app'))).toBe(false);
  });

  it.runIf(
    process.platform === 'darwin' && existsSync(`${MAC_APP_RESOURCES}/luts`),
  )('finds the LUTs bundled with an installed Kdenlive.app', () => {
    expect(kdenliveLutDirectories()).toContain(`${MAC_APP_RESOURCES}/luts`);
  });
});
