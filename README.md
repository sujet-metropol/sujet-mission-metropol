# SUJET · Миссия Метрополь

[Live site](https://sujet.live/) · [GitHub Pages mirror](https://sujet-metropol.github.io/sujet-mission-metropol/)

Run `npm run dev` with Python 3 installed and open [localhost:4173](http://127.0.0.1:4173/). The site uses static HTML, CSS and JavaScript with no build step.

## Ticket checkout

The [SUJET ticket page](https://sujet.live/tickets/) and the [GitHub Pages mirror](https://sujet-metropol.github.io/sujet-mission-metropol/tickets/) open the [original January 16 event](https://ticketcode.ru/event/sujet). TicketCode handles orders, СБП payments through YooKassa and ticket delivery by email. Only the public event ID belongs in `docs/tickets/event.js`. Keep keys, customer data and preview links outside the repository.

The ticket names **Early Birds**, **Early Birds — 2 персоны** and **VIP билет — 1 персона** stay the same throughout sales. Early Birds costs 5,000 ₽ for one guest or 9,500 ₽ for two through January 4. At 00:00 Moscow time on January 5, 2027, these prices rise to 7,000 ₽ and 14,000 ₽. VIP stays at 10,000 ₽ per person. A pair receives one ticket and enters together. Count two guests per pair when setting inventory.

TicketCode determines the amount charged. Keep its Early Bird dates and base prices aligned with `docs/tickets/index.html` and `booking.js`. Run `node --test tests/tickets.cjs` to verify the cutoff and both checkout links without placing an order. To disable the website checkout, use `window.sujetEvent = {}` and bump the script version in both HTML pages. Manage direct ticket sales separately in TicketCode.

On phones, the ticket list needs extra height to clear TicketCode’s fixed button. When the embedded frame sends `TC_GOAL` with `begin_checkout`, `booking.js` switches to a single scrolling area for buyer details. To check a widget update, open all three descriptions, select a ticket and tap «Оформить». The name, phone and email fields should appear together. Stop before submitting payment.

For a separate loopback test, put a draft event ID on one line in the ignored file `.ticketcode-preview` at the repository root and restart `npm run dev`. This replaces the event configuration only on [127.0.0.1](http://127.0.0.1:4173/tickets/). Remove the file and restart to follow the public configuration.

Push changes in `docs/` to `main` to update both sujet.live and GitHub Pages. The `site` symlink points to the same folder. Keep source media, drafts and archives outside `docs/` because every file there is public.

## Telegram Mini App

[@SujetLiveBot](https://t.me/SujetLiveBot) opens [the Telegram ticket URL](https://sujet.live/tickets/?telegram=1) from the Main Mini App configured in [BotFather](https://t.me/BotFather). Share the [entrance](https://t.me/SujetLiveBot?startapp) or go straight to [all tickets](https://t.me/SujetLiveBot?startapp=tickets) or [VIP](https://t.me/SujetLiveBot?startapp=vip). See [Telegram’s launch formats](https://core.telegram.org/bots/webapps#launching-the-main-mini-app).

Telegram shows the native SUJET monogram on emerald while the page loads. The Mini App then reuses the site's animated fan and eye for a short silent opening. A tap anywhere skips it. Reduced motion and data saver bypass it. Keep the renderer URLs in `docs/tickets/opening.js` in sync with `docs/index.html`.

Open leads to the SUJET ticket list. The «САЙТ», «ПРОГРАММА» and «БИЛЕТЫ» links sit above the invitation. «САЙТ» opens the website at `#premiere` inside the Mini App. The website and virtual tour share a «К билетам» button. Both this control and Telegram’s native Back button unload the frame and return to the ticket list. Back from VIP also returns to the list. The list is the root screen.

Both `startapp=tickets` and the older `startapp=checkout` skip the animation and open SUJET’s ticket list. TicketCode loads only when the guest selects a purchase action such as «Выбрать билеты». The reservation phone link is available on both the regular and VIP invitations.

«Программа вечера» opens the [evening program](docs/tickets/program/index.html) below «Билеты» on the website and from the Mini App ticket list or checkout header. Its photo loads only when guests open the program. In Telegram, «К билетам» and native Back close the program and leave the underlying ticket list or TicketCode order in place. To check this locally, [open the Mini App ticket list](http://127.0.0.1:4173/tickets/?telegram=1#tickets), open checkout, expand a ticket description, visit the program and return. The description should still be expanded.

The Mini App uses the same event, ticket page and checkout as the website. If the bank link cannot open inside Telegram, the link at the bottom of checkout opens the event in a browser. Guests may need to select their tickets again there. No bot token or webhook is needed for these launch links. The page uses the start parameter only to choose a view and does not populate buyer details from Telegram.

Run `node --test tests/telegram.cjs tests/tickets.cjs` to check simulated Telegram navigation, pricing and checkout links. Also test the published bot on a phone, including the browser fallback, before sharing the link.

## Telegram chat

In a private chat with [@SujetLiveBot](https://t.me/SujetLiveBot), `/start` displays the reservation number and requests a [persistent keyboard](https://core.telegram.org/bots/api#replykeyboardmarkup) with three direct Mini App buttons. «САЙТ» opens the website, «ПРОГРАММА» opens the evening program and «БИЛЕТЫ» opens the SUJET ticket list. Send `/start` once to refresh an older keyboard.

The [menu beside the message field](https://core.telegram.org/bots/features#menu-button) opens the SUJET ticket page with all three destinations in the header. Neither these links nor the keyboard buttons send chat messages. Manually entered `/site`, `/program` and `/tickets` still receive a button as a fallback. Guests can use `/table` or a previously displayed «Забронировать стол» button for the reservation number and `/help` for instructions.

[The bot](bot/telegram_bot.py) answers through the [incoming webhook response](https://core.telegram.org/bots/api#making-requests-when-getting-updates). Telegram sends HTTPS requests to `/telegram/updates` on sujet.live. The handler needs no outbound Telegram connection, bot token or chat database. Run `python3 -m unittest discover -s tests -p test_bot.py` for offline tests.

The VPS installation is separate from site publication. The [nginx location](deploy/sujet-bot.conf) forwards only this endpoint to the [systemd service](deploy/sujet-bot.service) on loopback. Install the Python source at `/opt/sujet-bot/telegram_bot.py` and restart the service when changing the menu. The root-only credential file `/etc/sujet-bot/webhook` contains the installation time in Unix seconds and a random URL-safe secret separated by a space. Keep this file when updating the service. It authenticates Telegram and excludes messages queued before activation.

On the configured workstation, `python3 tools/connect_bot.py --check` uses the private FirstVDS admin session helper to test the three destinations, booking and help over HTTPS without messaging anyone. For initial webhook registration, omit `--check` and enter the BotFather token at the hidden prompt. Registration checks the bot username and refuses to replace an unrelated webhook. Neither the token nor the webhook secret belongs in Git or the public web root.

After installing the handlers, run `python3 tools/connect_bot.py --menu` to install the direct «Меню» button. This checks the active webhook and verifies the saved button type, label and URL. It leaves the slash commands, webhook and Main Mini App in place. Check the menu in a private chat with the reply keyboard dismissed.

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
