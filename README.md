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

## Telegram chat

[@SujetLiveBot](https://t.me/SujetLiveBot) uses Telegram’s [native command menu](https://core.telegram.org/bots/features#menu-button). Each command returns an [inline Mini App button](https://core.telegram.org/bots/webapps#inline-button-mini-apps) for that destination. These buttons work independently of the Main Mini App setting in BotFather, which stays off to hide the extra Open App shortcut.

| Menu | Command | Mini App destination |
| --- | --- | --- |
| САЙТ | `/site` | [Website](https://sujet.live/) |
| ПРОГРАММА | `/program` | [Evening program](https://sujet.live/tickets/program/) |
| БИЛЕТЫ | `/tickets` | [SUJET ticket selection](https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets) |

BotFather’s Launch Screen uses the SUJET crest and `#0b3027` for the background and header in both light and dark modes. Some Telegram clients show a plain panel when starting from a chat button. Each new reply opens [the dedicated launch screen](docs/mini/index.html) with `?view=site`, `?view=program` or `?view=tickets`. It shows the same crest in gold for 650 ms, then replaces itself with the selected page. The Telegram fragment stays on the same origin. Ordinary website visits bypass this screen entirely.

Selecting a native menu command sends it to the bot. Tapping the resulting button opens the page inside Telegram. Older replies retain their original buttons. Existing guests can send `/start` once to clear the old persistent keyboard. The unlisted `/table` command still provides the reservation number. The welcome message and the program also include it.

Both the regular ticket page and old Telegram ticket links show the SUJET invitation before TicketCode. The program and the table reservation number sit below the venue in that order. The program also opens over an active order. «К билетам» closes it without resetting TicketCode. Test by opening checkout, expanding a ticket description, visiting the program and checking that the description is still expanded on return. Do not submit a payment.

## Bot deployment

[Publish SUJET Telegram bot](https://github.com/sujet-metropol/sujet-mission-metropol/actions/workflows/sujet-bot.yml) tests and publishes changes to `bot/telegram_bot.py` on pushes to `main`. The [installed publisher](deploy/sujet-bot-publish) fetches only that file at the latest main revision, checks syntax, restarts the isolated service when the contents change and checks seven simulated replies over HTTPS. It restores the previous handler on an unsuccessful activation. The [nginx route](deploy/sujet-bot.conf) and [systemd service](deploy/sujet-bot.service) deliver [webhook responses](https://core.telegram.org/bots/api#making-requests-when-getting-updates) without a Telegram token or chat database on the VPS.

On the configured workstation, run these checks and updates directly without requesting a new administrator session or token from the owner.

| Command | Purpose |
| --- | --- |
| `python3 tools/connect_bot.py --check` | Check the live webhook replies, link destinations and reservation number without messaging guests. |
| `python3 tools/connect_bot.py --status` | Read Telegram’s saved command list, menu button type and Main Mini App flag. |
| `python3 tools/connect_bot.py --publish` | After pushing bot menu changes, publish the current main handler, check it, sync Russian and default private commands, and verify Telegram’s saved menu. |
| `python3 tools/connect_bot.py --menu` | Sync the native menu alone after checking the live handler. |

The dedicated SSH key at `~/.ssh/sujet_bot_publish` is also stored as `SUJET_BOT_PUBLISH_KEY` in the main-only `sujet-live` GitHub environment. Its account has a root-owned authorized keys file with a restricted forced command. Only `check` and `publish` are accepted. To revoke access, remove that public key from `/var/lib/sujet-bot-publish/.ssh/authorized_keys` and delete the environment secret. Changes to `/usr/local/sbin/sujet-bot-publish`, its sudo rule or the service itself require separate administrator access.

The Telegram token stays in the local desktop keyring. Use `--menu --remember` in a private terminal only for first setup or rotation. To forget the local copy, use `secret-tool clear application sujet-live bot sujetlivebot`. The webhook secret stays in the server’s root-only `/etc/sujet-bot/webhook`. Running the tool without a mode is reserved for initial webhook registration and needs the temporary admin session.

Run `python3 -m unittest discover -s tests -p 'test_bot*.py'` and `node --test tests/telegram.cjs tests/tickets.cjs` for offline tests.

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
