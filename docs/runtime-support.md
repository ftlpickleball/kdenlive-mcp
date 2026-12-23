# Runtime support matrix

| Platform          | Status             | Node | Kdenlive / MLT                | FFmpeg                      |
| ----------------- | ------------------ | ---- | ----------------------------- | --------------------------- |
| Windows 10/11 x64 | Tested             | 22+  | Kdenlive 26.04.2 / MLT 7.39.0 | Kdenlive FFmpeg 8.0.1       |
| Ubuntu 24.04 x64  | CI tested          | 22+  | Distribution `melt` package   | Distribution FFmpeg package |
| macOS arm64       | Alpha              | 22+  | Kdenlive.app 26.12 / MLT 7.43 | Kdenlive.app FFmpeg 9.1     |
| Other ARM         | Not release-tested | —    | —                             | —                           |

macOS alpha: the server finds `melt`, `ffmpeg`, and `ffprobe` inside
`/Applications/Kdenlive.app` (or `~/Applications`) with no configuration, pins a
bundled `melt` to the bundle's own MLT plugins, and renders Qt titles headlessly.
Unit tests, real-ffprobe media tests, and render and MCP acceptance pass on one
machine (macOS 27.3, Apple silicon). There is no macOS CI yet; report regressions.

The machine-readable policy is [runtime-manifest.json](../config/runtime-manifest.json).
`kdenlive-mcp --doctor` is authoritative for one installation: it probes actual
executables, versions, services, filters, transitions, codecs, and encoders.

The first public release uses external runtimes. This avoids silently shipping a
Kdenlive/MLT/FFmpeg build whose module and codec licenses have not been audited as
one distributable bundle. Future self-contained runtime archives require exact
source offers, configure flags, module inventories, notices, and legal review.
