# SUJET · Миссия Метрополь

[Live site](https://sujet-metropol.github.io/sujet-mission-metropol/)

Run `npm run dev` with Python 3 installed and open [localhost:4173](http://127.0.0.1:4173/). The site uses static HTML, CSS and JavaScript with no build step.

GitHub Pages publishes `docs/` from `main`. The `site` symlink points to the same folder. Keep source media, drafts and archives outside `docs/` because every file there is public.

- `docs/index.html` contains the event details, lineup and links. The sections are `#premiere`, `#artists` and `#guests`.
- `docs/assets/premiere/` contains the animation, layout and artwork. The poster is `docs/assets/paper-mask.webp`.
- `docs/assets/fonts/` contains the web fonts and their licenses.
- `docs/assets/sujet.ics` is the calendar download. Update it alongside the event details in the HTML.

## Mobile motion

`premiere.js` handles layout, scrolling and timing. `paint.js` draws each frame in a worker, with the same drawing functions available on the page if the worker fails. Keep the two scripts in their current order.

To run the optional browser check, start the preview, install `puppeteer-core` locally with `npm install --no-save --package-lock=false puppeteer-core`, then run `node tests/mobile.cjs`. Set `CHROME_BIN` if Chromium is outside `/usr/bin/chromium`. The test accepts an optional site URL and uses an emulated 390 × 844 viewport, 3× pixel density, 3× CPU slowdown and a 4 Mbps connection. It checks all eight animation loops, rotation, replay, skipping and reduced motion.

In the December 2026 Chromium comparison with revision `b696d94`, the first painted frame moved from about 3.7 to 2.2 seconds. Moving drawing off the main thread and decoding portrait files asynchronously brought the resting portraits from roughly 23 to 30 fps. Caching additional radial gradients gave no consistent improvement, so the renderer still draws them directly. The dense fan remains the slowest part of the opening. Use repeated runs on the same machine when comparing changes.
