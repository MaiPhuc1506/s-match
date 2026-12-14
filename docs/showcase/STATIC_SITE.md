# Static showcase maintenance

Public URL: https://maiphuc1506.github.io/s-match/

`showcase/` is a complete, standalone HTML/CSS/JavaScript website. It uses locally hosted fonts, original S-Match imagery and no runtime APIs, analytics, third-party scripts, login, database or application server. There is no Node/Next.js build or runtime requirement.

## Preview

```sh
python3 -m http.server 4317 --bind 127.0.0.1 --directory showcase
```

Visit `http://127.0.0.1:4317/`. Marketing image links work without JavaScript; supported browsers enhance them into a keyboard-accessible native dialog. Escape and Close dismiss it and return focus to the invoking link.

## Publishing isolation

GitHub Pages publishes `/` from the dedicated `gh-pages` branch. That branch contains only the contents of `showcase/`, including `.nojekyll`. It does not contain application source or application deployment configuration. No new repository workflow is required.

Before every future push, inspect current repository workflows and webhooks and any relevant deployment integration. The initial publishing audit found zero Actions workflows and zero repository webhooks; remote `develop` matched the initial source HEAD. This is an observation at publication time, not a permanent guarantee for future repository configuration.

Publish only reviewed documentation/assets. Use a fast-forward update; never force-push or copy application directories onto the publishing branch. Confirm the final public URL returns HTTP 200 and its assets are accessible before printing any QR code.

## Assets

- `assets/01…06*.png`: exact copies of six approved 1320 × 2868 exports, available for full-resolution viewing.
- Corresponding WebP files: optimized derivatives at 660 and 1320 pixels wide.
- `product-overview-900.webp` and `product-overview-1800.webp`: derivatives of the existing 6000 × 3300 overview composition.
- `system-architecture.jpeg` and `matchmaking-flow.png`: unchanged embedded images extracted from the original final submission.
- `brand-mark.svg`, `PlusJakartaSans.ttf` and `PlusJakartaSans-OFL.txt`: copied existing branding and licensed font assets.

Original screenshot editor projects and all original exports remain outside this static website and must be preserved. Device-frame terms and other credits are recorded in `credits.html`.
