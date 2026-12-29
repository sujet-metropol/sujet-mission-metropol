"""Register @SujetLiveBot or update its command menu from a private terminal."""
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
COMMANDS = [
    {"command": "tickets", "description": "Выбрать и купить билеты"},
    {"command": "table", "description": "Телефон для бронирования стола"},
    {"command": "program", "description": "Посмотреть программу вечера"},
    {"command": "start", "description": "Вернуться в главное меню"},
    {"command": "help", "description": "Как пользоваться ботом"},
]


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

    replies = {item["command"]: simulate("/" + item["command"]) for item in COMMANDS}
    table, tickets = replies["start"]["reply_markup"]["keyboard"]
    booking = simulate(table[0]["text"])["text"]
    if (tickets[0]["web_app"]["url"] != "https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets"
            or "+7 985 999-80-09" not in booking):
        raise SystemExit("Unexpected menu. Check the webhook before registering.")
    program = replies["program"]["reply_markup"]["inline_keyboard"][0][0]
    if (replies["table"]["text"] != booking
            or replies["tickets"]["reply_markup"]["inline_keyboard"][0][0] != tickets[0]
            or program["web_app"]["url"] != "https://sujet.live/tickets/program/"
            or "/start" not in replies["help"]["text"]):
        raise SystemExit("Unexpected command reply. Check the webhook before registering.")
    print("All five commands and both keyboard choices verified. No messages sent.")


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
    scope = {"type": "all_private_chats"}
    # A language-specific list takes precedence over the shared private menu.
    for language in ("", "ru"):
        options = {"scope": scope, "language_code": language}
        current = api("getMyCommands", **options)
        if current == COMMANDS or (language and not current):
            continue
        api("setMyCommands", commands=COMMANDS, **options)
        if api("getMyCommands", **options) != COMMANDS:
            raise SystemExit("Telegram did not confirm the command list.")
    api("setChatMenuButton", menu_button={"type": "commands"})
    if api("getChatMenuButton")["type"] != "commands":
        raise SystemExit("Telegram did not confirm the menu button.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="test the live replies without changing Telegram")
    mode.add_argument("--menu", action="store_true", help="update only the private chat command menu")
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
        print("Verified @SujetLiveBot command menu in Telegram.")
        for item in COMMANDS:
            print(f'/{item["command"]} — {item["description"]}')
        return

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
