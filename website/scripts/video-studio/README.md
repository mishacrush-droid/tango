# Tango Video Studio

Deterministic 1920×1080 (30 fps) motion-graphics renderer for Tango's bilingual (FR & EN) landing page demo videos, posters, and WebVTT captions.

## Outputs (`website/apps/web/public/videos/`)

- `tango-sequestre-workflow-{fr,en}.{mp4,jpg,vtt}` — 30 s end-to-end 4-step milestone workflow & live double-entry ledger
- `tango-client-protection-{fr,en}.{mp4,jpg,vtt}` — 26 s guest client portal, v1 → v2 versioning, human-only disputes & declining fees
- `tango-copilot-salaire-{fr,en}.{mp4,jpg,vtt}` — 26 s Contract Radar, Scope-to-Séquestre, human-gated reminders & upcoming Tango Salaire roadmap

## Re-rendering (macOS + existing Playwright)

1. Compile the H.264/AAC encoder (requires macOS Xcode Command Line Tools):
   ```bash
   mkdir -p /tmp/tango-video-build/{bin,audio,fonts}
   swiftc -O website/scripts/video-studio/encode-mp4.swift -o /tmp/tango-video-build/bin/encode-mp4 \
     -framework AVFoundation -framework CoreGraphics -framework CoreVideo -framework CoreMedia -framework ImageIO
   ```
2. Synthesize ambient audio beds:
   ```bash
   python3 website/scripts/video-studio/generate-audio.py sequestre 30 /tmp/tango-video-build/audio/sequestre.wav
   python3 website/scripts/video-studio/generate-audio.py client 26 /tmp/tango-video-build/audio/client.wav
   python3 website/scripts/video-studio/generate-audio.py copilot 26 /tmp/tango-video-build/audio/copilot.wav
   ```
3. Place `Oranienbaum`, `Inter`, and `JetBrains Mono` `.woff2` files + `local-fonts.css` in `/tmp/tango-video-build/fonts/`.
4. Render all 6 videos (or pass `--keyframes` for fast visual review, `--only=sequestre:fr` for a single asset):
   ```bash
   node website/scripts/video-studio/render.mjs --scratch=/tmp/tango-video-build --concurrency=6
   ```
