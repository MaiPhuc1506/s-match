# S-Match Product Film

The supplied original master is preserved outside the static checkout. Public assets are only:

- `assets/video/S-Match-Product-Film-Web.mp4` — 45 seconds, 1920×1080, 60 FPS, H.264 High/yuv420p, original AAC stereo copied without re-encoding, MP4 fast start.
- `assets/video/S-Match-Product-Film-Thumbnail.webp` — actual master frame at 42.5 seconds, 1600×900.

The Hero CTA links to `#film`. The poster is a direct MP4 link; JavaScript enhances it into a native accessible dialog and attaches `video.src` only after Play. There is no initial MP4 request, autoplay, player dependency or application API. Native controls, playsinline, preload="none", close/pause/focus restoration and supported fullscreen are retained. The no-JavaScript fallback opens the real web MP4.

For future replacement, retain the new master separately and inspect duration/codecs/size, create a separate quality-based derivative, copy original AAC when compatible, extract an actual thumbnail and update duration labels. Do not add voice-over, subtitles, watermarks or alter the original soundtrack. Review the static-only diff and publish a non-force fast-forward to gh-pages. Do not change develop, PRs, application configuration, URL, QR or poster.
