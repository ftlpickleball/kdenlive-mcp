import { listKdenliveEffects } from '@kdenlive-mcp/project-core';
import {
  probeCapabilities,
  SpawnCommandRunner,
} from '@kdenlive-mcp/runtime-probe';

export interface DoctorCheck {
  readonly id: string;
  readonly status: 'pass' | 'warning' | 'fail';
  readonly message: string;
  readonly fix?: string;
}

export interface DoctorReport {
  readonly schemaVersion: 1;
  readonly ok: boolean;
  readonly checks: readonly DoctorCheck[];
  readonly capabilities: Awaited<ReturnType<typeof probeCapabilities>>;
}

/** Install guidance for a missing runtime executable on the given platform. */
export function runtimeFixHint(
  id: 'ffmpeg' | 'ffprobe' | 'melt',
  platform: NodeJS.Platform = process.platform,
): string {
  if (platform === 'darwin')
    return id === 'melt'
      ? 'Install Kdenlive.app into /Applications or ~/Applications (it bundles melt, ffmpeg, and ffprobe), or set KDENLIVE_ROOT, MLT_ROOT, or MELT_PATH.'
      : `Install Kdenlive.app (it bundles ${id}), run brew install ffmpeg, or set ${id.toUpperCase()}_PATH.`;
  return id === 'melt'
    ? 'Install Kdenlive/MLT or set KDENLIVE_ROOT, MLT_ROOT, or MELT_PATH. Snap and Flatpak Kdenlive builds keep melt sandboxed; install the distribution melt package as well.'
    : `Install FFmpeg or set ${id.toUpperCase()}_PATH.`;
}

/** Install guidance for missing frei0r color effects on the given platform. */
export function frei0rFixHint(
  platform: NodeJS.Platform = process.platform,
): string {
  return platform === 'darwin'
    ? 'Point KDENLIVE_ROOT at Kdenlive.app/Contents/MacOS; its bundled MLT ships the frei0r plugins.'
    : 'Install the frei0r plugins for MLT (Debian/Ubuntu: sudo apt install frei0r-plugins; Fedora: frei0r-plugins).';
}

export async function runDoctor(): Promise<DoctorReport> {
  const capabilities = await probeCapabilities({
    runner: new SpawnCommandRunner(),
  });
  const checks: DoctorCheck[] = [];
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  checks.push(
    nodeMajor >= 22
      ? {
          id: 'node',
          status: 'pass',
          message: `Node.js ${process.versions.node}`,
        }
      : {
          id: 'node',
          status: 'fail',
          message: `Node.js ${process.versions.node} is unsupported`,
          fix: 'Install Node.js 22 or newer.',
        },
  );
  for (const [id, executable] of [
    ['ffmpeg', capabilities.ffmpeg],
    ['ffprobe', capabilities.ffprobe],
    ['melt', capabilities.mlt],
  ] as const) {
    checks.push(
      executable.available
        ? {
            id,
            status: 'pass',
            message: `${executable.version ?? 'version unknown'} at ${executable.path ?? 'unknown path'}`,
          }
        : {
            id,
            status: 'fail',
            message: `${id} was not discovered or could not run`,
            fix: runtimeFixHint(id),
          },
    );
  }
  const requiredMlt = [
    ['producer', 'avformat', capabilities.mlt.producers],
    ['consumer', 'avformat', capabilities.mlt.consumers],
    ['filter', 'qtext', capabilities.mlt.filters],
    ['filter', 'avfilter.subtitles', capabilities.mlt.filters],
    ['transition', 'qtblend', capabilities.mlt.transitions],
    ['transition', 'mix', capabilities.mlt.transitions],
  ] as const;
  for (const [kind, service, available] of requiredMlt) {
    if (!capabilities.mlt.available) break;
    checks.push(
      available.includes(service)
        ? {
            id: `mlt-${kind}-${service}`,
            status: 'pass',
            message: `MLT ${kind} ${service} is available`,
          }
        : {
            id: `mlt-${kind}-${service}`,
            status: service === 'qtext' ? 'warning' : 'fail',
            message: `MLT ${kind} ${service} is unavailable`,
            fix: 'Use a complete Kdenlive/MLT installation with Qt and avformat modules.',
          },
    );
  }
  if (capabilities.mlt.available) {
    const allEffects = listKdenliveEffects({
      availableFilters: capabilities.mlt.filters,
      availableTransitions: capabilities.mlt.transitions,
      includeDeprecated: false,
    });
    const unavailable = allEffects.filter(
      (effect) => effect.available === false,
    );
    checks.push({
      id: 'effects',
      status: unavailable.length === 0 ? 'pass' : 'warning',
      message:
        unavailable.length === 0
          ? `All ${String(allEffects.length)} Kdenlive effects are available`
          : `${String(allEffects.length - unavailable.length)} of ${String(allEffects.length)} Kdenlive effects are available; unavailable by category: ${[
              ...new Set(unavailable.map((effect) => effect.category)),
            ]
              .map(
                (category) =>
                  `${category} ${String(unavailable.filter((effect) => effect.category === category).length)}`,
              )
              .join(', ')}`,
      ...(unavailable.length === 0
        ? {}
        : {
            fix: 'Optional: install MLT plugin packages for the missing effects (frei0r-plugins for frei0r.*, LADSPA plugin packs such as swh-plugins and tap-plugins for ladspa.*, GPU effects only run inside Kdenlive and are never available to headless renders).',
          }),
    });
    const colorEffects = listKdenliveEffects({
      availableFilters: capabilities.mlt.filters,
      category: 'color',
    });
    const missing = colorEffects.filter((effect) => effect.available === false);
    const missingFrei0r = missing.some((effect) =>
      effect.service.startsWith('frei0r.'),
    );
    checks.push(
      missing.length === 0
        ? {
            id: 'color-effects',
            status: 'pass',
            message: `All ${String(colorEffects.length)} Kdenlive color correction effects are available`,
          }
        : {
            id: 'color-effects',
            status: 'warning',
            message: `${String(missing.length)} of ${String(colorEffects.length)} Kdenlive color correction effects are unavailable: ${missing.map((effect) => effect.kdenliveId).join(', ')}`,
            fix: missingFrei0r
              ? frei0rFixHint()
              : 'Use a complete Kdenlive/MLT installation with avfilter and plus modules.',
          },
    );
  }
  for (const encoder of ['ffv1', 'libx264', 'aac', 'pcm_s16le']) {
    if (!capabilities.ffmpeg.available) break;
    checks.push(
      capabilities.ffmpeg.encoders.includes(encoder)
        ? {
            id: `encoder-${encoder}`,
            status: 'pass',
            message: `FFmpeg encoder ${encoder} is available`,
          }
        : {
            id: `encoder-${encoder}`,
            status:
              encoder === 'ffv1' || encoder === 'pcm_s16le'
                ? 'fail'
                : 'warning',
            message: `FFmpeg encoder ${encoder} is unavailable`,
            fix: 'Install a full FFmpeg build or choose another validated export profile.',
          },
    );
  }
  return {
    schemaVersion: 1,
    ok: checks.every((check) => check.status !== 'fail'),
    checks,
    capabilities,
  };
}
