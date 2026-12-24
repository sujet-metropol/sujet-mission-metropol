# SUJET · Миссия Метрополь

[Live site](https://sujet-metropol.github.io/sujet-mission-metropol/)

Run `npm run dev` with Python 3 installed and open [localhost:4173](http://127.0.0.1:4173/). The site uses static HTML, CSS and JavaScript with no build step.

GitHub Pages publishes `docs/` from `main`. The `site` symlink points to the same folder. Keep source media, drafts and archives outside `docs/` because every file there is public.

- `docs/index.html` contains the event details, SUJET manifesto, lineup and links. Open [the manifesto](http://127.0.0.1:4173/#sujet) to skip the opening and start at the reel.
- `docs/assets/premiere/absinthe.css` sets the event palette and loads after the scene styles. [The key and champagne scene](http://127.0.0.1:4173/#clef) follows the roulette and leads into the artist deck.
- `docs/assets/premiere/manifesto.css` styles the text, thread, film reel, feathers and detective illustration. The gold thread follows separate portrait and landscape paths in the HTML. Keep their endpoints aligned across adjacent sections.
- [The brand opening](http://127.0.0.1:4173/#premiere) lands the seal beside the masked portrait. The first scroll docks it in the corner. The date and venue are in [the invitation](http://127.0.0.1:4173/#guests).
- [The artist sequence](http://127.0.0.1:4173/#artists) opens on `metropol-cat.jpg`. The original print is shared by the poster and card backs. The live crest, moving head and keyhole are separate layers in `playbill.css` and `index.html`. If replacing the poster, check the alignment of the SVG artwork against the new print.
- `docs/assets/premiere/` contains the animation, layout and artwork. The poster is `docs/assets/paper-mask.webp`.
- `docs/assets/fonts/` contains the web fonts and their licenses.
- `docs/assets/sujet.ics` is the calendar download. Update it alongside the event details in the HTML.

## Mobile motion

The deck uses a sticky stage and native vertical scrolling. Each performer has a stop. A swipe, a button or an arrow key moves to the corresponding stop. Reduced motion keeps the poster above a manually controlled deck. Run `node tests/keyhole.cjs` with the preview server running to check both scroll sequences and the local file fallback.

`premiere.js` handles layout, scrolling and timing. `paint.js` provides the shared choreography, the Canvas 2D renderer and the artist worker. `fan.js` draws the intro directly on the GPU with WebGL 2 when available. The worker loads `portraits.js` to composite the artist layers on one shared WebGL 2 surface. It keeps textures for the two most recent acts and transfers completed frames to the visible cards. Canvas 2D can take over if either graphics context is unavailable or lost. Keep the scripts in their current order.

To run the optional browser check, start the preview, install `puppeteer-core` locally with `npm install --no-save --package-lock=false puppeteer-core`, then run `node tests/mobile.cjs`. Set `CHROME_BIN` if Chromium is outside `/usr/bin/chromium`. The test accepts an optional site URL and uses an emulated 390 × 844 viewport, 3× pixel density, 3× CPU slowdown and a 4 Mbps connection. It checks all eight animation loops, rotation, replay, skipping and reduced motion.

For headless Chromium on a Linux machine with a working Vulkan driver, run `SUJET_GPU=vulkan node tests/mobile.cjs`. The test verifies hardware compositing, measures canvas submissions for the intro and portraits, and traces Chromium compositor frames for the cat, poster fold, first flip and seven artist turns. It also simulates context loss in the deck and during intro replay. Compare runs on the same machine and check physical phones separately.

In the December 2026 comparison with `3512644`, the fan and unfolding feathers went from 18–21 fps to about 57–60 fps on a Radeon 660M with mobile emulation. The full opening went from about 34 fps to 58–60 fps. Physical phones can differ.

The eight artist loops target 60 fps. Revision `8c6be19` capped them at 30. Lifting the cap alone left the busiest layered portraits at 38–45 fps. GPU compositing brought all eight to about 60 fps in the same mobile emulation. Preparing the tinted prints as each photo loads and transferring the finished bitmap directly also improved the card turns. The artwork, pixel density limits and individual loop durations are unchanged.
