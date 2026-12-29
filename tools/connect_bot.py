"""Register @SujetLiveBot or install its direct menu from a private terminal."""
import argparse
import getpass
import json
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

WEBHOOK = "https://sujet.live/telegram/updates"
BOT = "sujetlivebot"
TICKETS = "https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets"
DESTINATIONS = [
    ("site", "САЙТ", "https://sujet.live/"),
    ("program", "ПРОГРАММА", "https://sujet.live/tickets/program/"),
    ("tickets", "БИЛЕТЫ", TICKETS),
]
MENU_BUTTON = {"type": "web_app", "text": "Меню", "web_app": {"url": TICKETS}}


def post(url, data, headers=None):
    request = Request(url, json.dumps(data).encode(), {"Content-Type": "application/json", **(headers or {})})
    with urlopen(request, timeout=15) as result:
        return json.load(result)


def check_route(secret):
    headers = {"X-Telegram-Bot-Api-Secret-Token": secret}

    def simulate(text):
        return post(WEBHOOK, {"message": {
            "date": int(time.time()), "chat": {"type": "private", "id": 1}, "text": text
        }}, headers)

    welcome = simulate("/start")
    keyboard = [[{"text": label, "web_app": {"url": url}}] for _, label, url in DESTINATIONS]
    if welcome["reply_markup"]["keyboard"] != keyboard or not welcome["reply_markup"].get("is_persistent"):
        raise SystemExit("Unexpected menu. Check the webhook before registering.")
    for (name, _, _), row in zip(DESTINATIONS, keyboard):
        command = "/" + name
        if simulate(command)["reply_markup"]["inline_keyboard"] != [row]:
            raise SystemExit(f"Unexpected reply to {command}. Check the webhook before registering.")
    booking = simulate("/table")["text"]
    if ("+7 985 999-80-09" not in welcome["text"] or "+7 985 999-80-09" not in booking
            or simulate("Забронировать стол")["text"] != booking or "/start" not in simulate("/help")["text"]):
        raise SystemExit("Unexpected booking or help reply. Check the webhook before registering.")
    print("Verified all three destinations, booking and help. No messages sent.")


def check_bot(api):
    if api("getMe")["username"].lower() != BOT:
        raise SystemExit("This token belongs to another bot. Nothing changed.")
    return api("getWebhookInfo")["url"]


def register(api, secret):
    current = check_bot(api)
    if current and current != WEBHOOK:
        raise SystemExit("Another webhook is active. Nothing changed.")
    api("setWebhook", url=WEBHOOK, secret_token=secret, allowed_updates=["message"])
    if api("getWebhookInfo")["url"] != WEBHOOK:
        raise SystemExit("Telegram did not confirm the webhook.")


def set_menu(api):
    if check_bot(api) != WEBHOOK:
        raise SystemExit("The SUJET webhook is not active. Nothing changed.")
    # A command always sends a chat message. Open SUJET directly instead.
    api("setChatMenuButton", menu_button=MENU_BUTTON)
    if api("getChatMenuButton") != MENU_BUTTON:
        raise SystemExit("Telegram did not confirm the menu button.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="test the live replies without changing Telegram")
    mode.add_argument("--menu", action="store_true", help="connect the chat menu to the SUJET ticket page")
    args = parser.parse_args()
    # The FirstVDS helper uses the existing temporary admin connection.
    session = Path(__file__).resolve().parents[1] / "production/firstvds/session"
    _, secret = subprocess.check_output([session, "cat /etc/sujet-bot/webhook"], text=True).split()
    check_route(secret)
    if args.check:
        return
    if not sys.stdin.isatty():
        raise SystemExit("Run in a private terminal.")
    token = getpass.getpass("Paste the @SujetLiveBot token from BotFather (hidden): ").strip()
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+", token):
        raise SystemExit("Invalid token format. Nothing changed.")

    def api(method, **params):
        result = post(f"https://api.telegram.org/bot{token}/{method}", params)
        if not result.get("ok"):
            raise SystemExit(f"Telegram did not accept {method}.")
        return result["result"]

    if args.menu:
        set_menu(api)
        print("Verified @SujetLiveBot direct menu in Telegram.")
        print("Send /start once to refresh the three direct buttons.")
        return

    started = time.time()
    register(api, secret)
    print("Connected @SujetLiveBot. Send /start in its private chat and check the three buttons.")
    input("After testing /start, press Enter to check delivery: ")
    info = api("getWebhookInfo")
    print("Pending updates:", info["pending_update_count"])
    if info.get("last_error_date", 0) >= int(started):
        print("Telegram reported a delivery error:", info.get("last_error_message", "unknown"))
    else:
        print("No new delivery errors reported by Telegram.")


if __name__ == "__main__":
    try:
        main()
    except HTTPError as exc:
        sys.exit(f"HTTP {exc.code}. Check the webhook and the BotFather token.")
    except (OSError, URLError, ValueError, KeyError, subprocess.CalledProcessError):
        sys.exit("Could not verify the connection. Check the SSH session, network and bot settings.")
