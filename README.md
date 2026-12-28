# SUJET · Миссия Метрополь

[Live site](https://sujet.live/) · [GitHub Pages mirror](https://sujet-metropol.github.io/sujet-mission-metropol/)

Run `npm run dev` with Python 3 installed and open [localhost:4173](http://127.0.0.1:4173/). The site uses static HTML, CSS and JavaScript with no build step.

## Ticket checkout

The public test uses TicketCode’s embed for a separate, unpublished event. Both [sujet.live](https://sujet.live/tickets/) and the [GitHub Pages mirror](https://sujet-metropol.github.io/sujet-mission-metropol/tickets/) use the same public widget ID in `docs/tickets/event.js`. Anyone with access to the site can make a real test payment. The draft stays outside TicketCode’s event listings. Keep account keys and private preview links out of the repository.

Open [the invitation](https://sujet.live/#guests) and select **Выбрать билеты**. Each option costs 10 ₽, including the pair. The pair is one ticket for two guests arriving together. Payment by СБП transfers real money. Test tickets cannot be used for admission.

To check a paid test, match the amount and order in YooKassa and **Заказы** in TicketCode. Confirm the payment notification was received, then check the buyer’s inbox for the ticket and event details. Before testing another payment, check for an existing pending or paid order.

For launch, keep the test draft unpublished. Configure the production event separately in TicketCode. Confirm inventory, guest counting for pairs, receipt handling and the pair’s end date before turning on the public links. The planned prices are 5,000 ₽ for one, 9,500 ₽ for a pair and 10,000 ₽ for VIP. The single changes to 7,000 ₽ on 5 January 2027 at 00:00 Moscow time. The site currently assumes pair sales end then. Set the single’s base and Early Bird prices in TicketCode so the provider charges the advertised amount. Verify the provider form before replacing the entire configuration in `docs/tickets/event.js` with `window.sujetEvent = { live: 'PUBLISHED_EVENT_ID' }` using the real ID. Use `window.sujetEvent = {}` to disable the website checkout. Bump `event.js?v` in both HTML pages with each switch. The site controls display only. Retire the draft inside TicketCode when testing ends so old direct links stop working. Run `node --test tests/tickets.cjs` to check the time boundary, test prices and checkout settings.

For a separate loopback test, put a draft event ID on one line in the ignored file `.ticketcode-preview` at the repository root and restart `npm run dev`. This replaces the event configuration only on [127.0.0.1](http://127.0.0.1:4173/tickets/). Remove the file and restart to follow the public configuration.

Push changes in `docs/` to `main` to update both sujet.live and GitHub Pages. The `site` symlink points to the same folder. Keep source media, drafts and archives outside `docs/` because every file there is public.

## Publishing

[Publish sujet.live](https://github.com/sujet-metropol/sujet-mission-metropol/actions/workflows/sujet-live.yml) runs on pushes that change `docs/`. To retry, choose **Run workflow** on `main`. The VPS always fetches the latest public `main`, even when rerunning an older job. To roll back, revert the affected changes in Git and push the revert to `main`.

The `sujet-live` GitHub environment allows only `main`. Its `SUJET_PUBLISH_KEY` is a dedicated SSH key restricted on the VPS to triggering the installed publisher. Each release contains only the tracked files in `docs/`. The server swaps the web root atomically and restores the previous release if its HTTPS page checks fail. The final Actions step checks external reachability separately.

The VPS runs an independently installed copy of [deploy/sujet-publish](deploy/sujet-publish) at `~sujet/.local/bin/sujet-publish`. Changes to the publisher require manual review and installation as the site user. The deployment key cannot replace it.

- `docs/index.html` contains the event details, SUJET manifesto, lineup and links. Open [the manifesto](http://127.0.0.1:4173/#sujet) to skip the opening and start at the reel.
- `docs/assets/premiere/absinthe.css` sets the event palette and loads after the scene styles. [The key and champagne scene](http://127.0.0.1:4173/#clef) follows the film and leads into the artist deck.
- `docs/assets/premiere/film.css` and `film.js` move [«СЕЙЧАС»](http://127.0.0.1:4173/#now) into [the Metropol film](http://127.0.0.1:4173/#film). The 29-second film starts automatically with sound when permitted. If the browser blocks audio, playback starts muted and a tap anywhere on the film enables sound without restarting it. Guests can scroll ahead at any time or let the film advance to the key. Reduced motion keeps the title and film separate and uses tap to play. The two MP4 files share the same cut at 1080p and 720p.
- `docs/assets/premiere/manifesto.css` styles the text, thread, film reel, feathers and detective illustration. The gold thread follows separate portrait and landscape paths in the HTML. Keep their endpoints aligned across adjacent sections.
- In [the opening](http://127.0.0.1:4173/#intro), tap the eye or speaker to enable the film soundtrack. Tap outside the eye to skip. The seal lands beside the masked portrait on Absinthe silk. The gold rim and the full inner disc turn in opposite directions around a shared vertical axis and line up as the seal docks in the corner. The date and venue are in [the invitation](http://127.0.0.1:4173/#guests).
- [The artist sequence](http://127.0.0.1:4173/#artists) opens on `metropol-cat.jpg`. The poster and every card back share an inline SVG in `playbill.css` that corrects the first name in «ЛИОНА ФИЛЬ». The source JPEG still carries the old spelling. When replacing the print, review that correction and check the alignment of the live crest, moving head and keyhole in `playbill.css` and `index.html`.
- `docs/assets/premiere/` contains the animation, layout and artwork. The poster is `docs/assets/paper-mask.webp`.
- `docs/assets/fonts/` contains the web fonts and their licenses.
- `docs/assets/sujet.ics` is the calendar download. Update it alongside the event details in the HTML.

## Venue tour

The address in the invitation opens [the tour](http://127.0.0.1:4173/tour/). Only the tour page loads its assets. Press «Начать тур» for a continuous 18.45-second walk, or choose a thumbnail to travel to that location. Drag to look around, pinch or scroll to zoom, and use the slider to pause at any point. The hall and fireplace also offer wider panoramas. Reduced motion and data saver make thumbnails open stills immediately. The play button still starts the walk.

The silent 60 fps route uses a stabilized edit of `IMG_0343.MOV`. The two MP4s in `docs/tour/media/` are forward and reverse encodes of the same 1,107 frames. The browser loads each direction on demand. The last camera turn blends two passes across the stained glass.

In `docs/tour/view.js`, WebGL projects the moving frames into 3D using camera poses from `route.js` and inverse depth maps from `geometry.webp`. The depth estimates use triangulated landmarks through the DJ booth. The final sweep uses relative depth. Movement stays close to the captured route. Local file previews and browsers without WebGL use flat pan and zoom. Update the two videos, stops, camera poses, depth maps and posters together when retiming the tour.

The panorama framing in `docs/tour/tour.js` follows the source images. The hall skips a damaged join between the columns with a short dissolve in WebGL. The fireplace view stays below the uneven ceiling stitch. Check these limits after replacing either panorama.

Run `node tests/tour.cjs` with the preview server and Puppeteer setup below to check playback, seeking, navigation, panorama framing, touch, reduced motion and fallback views.

## Mobile motion

The intro, seal, cat poster, card backs, closing eye and tour share `absinthe-crest.webp`. It combines the transparent gold artwork from `crest.webp` with the silk from `absinthe.css` inside the rim. The browser tabs use the 96px `icon.webp` version. If replacing the mark, check the ellipse and axis in `absinthe.css`. Both sides of the spinning seal use the same print. Reduced motion keeps the seal and fabric still.

Tap the key or use Space or Enter to flip its tag between 16 and SUJET. Drag sideways and release to swing it, or swipe vertically to keep scrolling. `key.js` handles the gesture and release. `story.css` keeps the idle sway separate. Reduced motion keeps direct control and skips the free swing.

The film buffers in the same inline player while the guest reads the manifesto. Playback begins as soon as the «СЕЙЧАС» section reaches the top of the viewport. The reveal follows the player's `playing` event so the gold glint stays aligned with the needle. The first two artist portraits load early. The remaining six wait until the film has four seconds buffered or the guest reaches the key or deck.

Run `node tests/film.cjs` to check two fresh visits under Chromium's strict autoplay policy. It measures the time from the headline to playback and the first moving frame. It also checks the eye tap, a silent manifesto, playback with sound after the initial gesture expires, the key handoff and a scroll-only visit.

The deck uses a sticky stage and native vertical scrolling. “Line Up” rises with the first turn and stays above the portraits until the poster returns. A swipe, a button or an arrow key moves to the corresponding performer. Reduced motion keeps the poster and title above a manually controlled deck. Run `node tests/keyhole.cjs` with the preview server running to check both scroll sequences and the local file fallback.

`premiere.js` handles layout, scrolling and timing. `paint.js` provides the shared choreography, the Canvas 2D renderer and the artist worker. `fan.js` draws the intro directly on the GPU with WebGL 2 when available. The worker loads `portraits.js` to composite the artist layers on one shared WebGL 2 surface. It keeps textures for the two most recent acts and transfers completed frames to the visible cards. Canvas 2D can take over if either graphics context is unavailable or lost. Keep the scripts in their current order.

The worker also prepares the full-size eye and portrait textures during the opening. The closing eye and the moving glove reuse those downloads. Keep the `paint.js` version in `index.html` and the worker URL in `premiere.js` in sync. The first artist and controls are laid out behind the poster before the flip starts.

To run the optional browser check, start the preview, install `puppeteer-core` locally with `npm install --no-save --package-lock=false puppeteer-core`, then run `node tests/mobile.cjs`. Set `CHROME_BIN` if Chromium is outside `/usr/bin/chromium`. The test accepts an optional site URL and uses an emulated 390 × 844 viewport, 3× pixel density, 3× CPU slowdown and a 4 Mbps connection. It checks all eight animation loops, rotation, replay, skipping and reduced motion.

For headless Chromium on a Linux machine with a working Vulkan driver, run `SUJET_GPU=vulkan node tests/mobile.cjs`. The test verifies hardware compositing, measures canvas submissions for the intro and portraits, and traces Chromium compositor frames for the spinning seal, its trip to the corner and back, the cat, poster fold, first flip and seven artist turns. It also simulates context loss in the deck and during intro replay. Compare runs on the same machine and check physical phones separately.

For short transitions, check the frame intervals as well as the average. One frame crossing the edge of the 780 ms flip sample changes its count by about 1.3 fps. The test reports the 95th percentile, longest gap and number of intervals over 25 ms for the opening, portrait handoff and first flip.

In the December 2026 comparison with `3512644`, the fan and unfolding feathers went from 18–21 fps to about 57–60 fps on a Radeon 660M with mobile emulation. The full opening went from about 34 fps to 58–60 fps. Physical phones can differ.

The eight artist loops target 60 fps. Revision `8c6be19` capped them at 30. Lifting the cap alone left the busiest layered portraits at 38–45 fps. GPU compositing brought all eight to about 60 fps in the same mobile emulation. Preparing the tinted prints as each photo loads and transferring the finished bitmap directly also improved the card turns. The artwork, pixel density limits and individual loop durations are unchanged.
