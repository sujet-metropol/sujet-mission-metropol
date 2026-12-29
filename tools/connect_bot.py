"""Deploy and check @SujetLiveBot without storing credentials in this project."""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

WEBHOOK = "https://sujet.live/telegram/updates"
BOT = "sujetlivebot"
DESTINATIONS = [
    ("site", "САЙТ", "https://sujet.live/"),
    ("program", "ПРОГРАММА", "https://sujet.live/tickets/program/"),
    ("tickets", "БИЛЕТЫ", "https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets"),
]
COMMANDS = [{"command": name, "description": label} for name, label, _ in DESTINATIONS]


KEY_ATTRIBUTES = ["application", "sujet-live", "bot", BOT]


def keyring(action, token=None):
    env = os.environ.copy()
    env.setdefault("XDG_RUNTIME_DIR", f"/run/user/{os.getuid()}")
    options = ["--label=SUJET · @SujetLiveBot"] if action == "store" else []
    result = subprocess.run(["secret-tool", action, *options, *KEY_ATTRIBUTES],
                            input=token or "", text=True, capture_output=True, env=env, timeout=60)
    if result.returncode and action == "store":
        raise SystemExit("Could not save the token to the desktop keyring.")
    return result.stdout.strip() if not result.returncode else ""


def remote(command):
    home = Path.home() / ".ssh"
    return subprocess.check_output([
        "ssh", "-4", "-nT", "-F", "/dev/null", "-i", home / "sujet_bot_publish",
        "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
        "-o", f"UserKnownHostsFile={home / 'known_hosts_sujet'}", "-o", "GlobalKnownHostsFile=/dev/null",
        "-o", "ConnectTimeout=15", "sujet-bot-publish@45.150.9.59", command,
    ], text=True, timeout=150)


def post(url, data, headers=None):
    request = Request(url, json.dumps(data).encode(), {"Content-Type": "application/json", **(headers or {})})
    with urlopen(request, timeout=15) as result:
        return json.load(result)


def check_route(replies):
    welcome = replies["/start"]
    if welcome["reply_markup"] != {"remove_keyboard": True}:
        raise SystemExit("Old keyboard still enabled.")
    for name, label, url in DESTINATIONS:
        button = {"text": label, "web_app": {"url": url}}
        if replies["/" + name]["reply_markup"] != {"inline_keyboard": [[button]]}:
            raise SystemExit(f"Unexpected reply to /{name}.")
    booking = replies["/table"]["text"]
    if ("+7 985 999-80-09" not in welcome["text"] or "+7 985 999-80-09" not in booking
            or replies["Забронировать стол"]["text"] != booking or "/start" not in replies["/help"]["text"]):
        raise SystemExit("Unexpected booking or help reply.")
    print("Verified three Mini App buttons, keyboard removal, booking and help. No messages sent.")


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
    mode.add_argument("--menu", action="store_true", help="restore the native private chat menu")
    mode.add_argument("--publish", action="store_true", help="deploy main, verify replies and sync the native menu")
    mode.add_argument("--status", action="store_true", help="read the current menu and Main Mini App settings")
    parser.add_argument("--remember", action="store_true", help="save a verified token in the desktop keyring")
    args = parser.parse_args()
    if args.publish:
        print(remote("publish").strip())
    if not args.status:
        check_route(json.loads(remote("check")))
    if args.check:
        return

    token = "" if args.remember else keyring("lookup")
    if not token:
        if not sys.stdin.isatty():
            raise SystemExit("Set up the token with --menu --remember in a private terminal.")
        token = getpass.getpass("Paste the @SujetLiveBot token from BotFather (hidden): ").strip()
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+", token):
        raise SystemExit("Invalid token format. Nothing changed.")

    def api(method, **params):
        result = post(f"https://api.telegram.org/bot{token}/{method}", params)
        if not result.get("ok"):
            raise SystemExit(f"Telegram did not accept {method}.")
        return result["result"]

    if args.menu or args.publish or args.status:
        if args.status:
            if check_bot(api) != WEBHOOK:
                raise SystemExit("Unexpected webhook.")
            if api("getChatMenuButton")["type"] != "commands":
                raise SystemExit("Native command menu is not active.")
            for language in ("", "ru"):
                current = api("getMyCommands", scope={"type": "all_private_chats"}, language_code=language)
                if current != COMMANDS and not (language and not current):
                    raise SystemExit("Unexpected private command list.")
        else:
            set_menu(api)
        print("Verified @SujetLiveBot native menu in Telegram.")
        for item in COMMANDS:
            print(f'/{item["command"]} — {item["description"]}')
        if args.remember:
            keyring("store", token)
            print("Saved the verified bot token in your desktop keyring.")
        main_app = api("getMe").get("has_main_web_app")
        print("Main Mini App:", {True: "enabled", False: "disabled"}.get(main_app, "unknown"))
        return

    # Only first-time webhook setup needs the private admin session.
    session = Path(__file__).resolve().parents[1] / "production/firstvds/session"
    _, secret = subprocess.check_output([session, "cat /etc/sujet-bot/webhook"], text=True).split()
    started = time.time()
    register(api, secret)
    print("Connected @SujetLiveBot. Send /start in its private chat and open the menu.")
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
    except (OSError, URLError, ValueError, KeyError, subprocess.SubprocessError):
        sys.exit("Could not verify the connection. Check the SSH session, network and bot settings.")
