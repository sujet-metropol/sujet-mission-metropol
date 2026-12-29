"""Register @SujetLiveBot once from a private terminal with Telegram access."""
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
    start = simulate("/start")
    table, tickets = start["reply_markup"]["keyboard"]
    if (tickets[0]["web_app"]["url"] != "https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets"
            or "+7 985 999-80-09" not in simulate(table[0]["text"])["text"]):
        raise SystemExit("Unexpected menu. Check the webhook before registering.")
    print("Both menu options verified on sujet.live. No messages sent.")


def register(api, secret):
    if api("getMe")["username"].lower() != BOT:
        raise SystemExit("This token belongs to another bot. Nothing changed.")
    info = api("getWebhookInfo")
    if info["url"] and info["url"] != WEBHOOK:
        raise SystemExit("Another webhook is active. Nothing changed.")
    api("setWebhook", url=WEBHOOK, secret_token=secret, allowed_updates=["message"])
    if api("getWebhookInfo")["url"] != WEBHOOK:
        raise SystemExit("Telegram did not confirm the webhook.")


def main():
    # The FirstVDS helper uses the existing temporary admin connection.
    session = Path(__file__).resolve().parents[1] / "production/firstvds/session"
    _, secret = subprocess.check_output([session, "cat /etc/sujet-bot/webhook"], text=True).split()
    check_route(secret)
    if sys.argv[1:] == ["--check"]:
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

    started = time.time()
    register(api, secret)
    print("Connected @SujetLiveBot. Send /start in its private chat, then tap Забронировать стол.")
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
