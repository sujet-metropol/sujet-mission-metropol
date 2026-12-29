"""Check private chat replies without contacting Telegram or creating orders."""
from http.client import HTTPConnection
from http.server import HTTPServer
import json
from pathlib import Path
import re
from threading import Thread
import unittest

from bot.telegram_bot import Webhook, reply
from tools.connect_bot import COMMANDS, WEBHOOK, register, set_menu

DESTINATIONS = [
    ("site", "САЙТ", "https://sujet.live/"),
    ("program", "ПРОГРАММА", "https://sujet.live/tickets/program/"),
    ("tickets", "БИЛЕТЫ", "https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets"),
]


def update(text, chat_type="private", date=100):
    return {"message": {"chat": {"type": chat_type, "id": 123}, "text": text, "date": date}}


class TelegramBotTest(unittest.TestCase):
    def test_menu_is_private_and_does_not_change_the_webhook(self):
        menus = {"": [], "ru": [{"command": "start", "description": "Старое меню"}]}
        button = {"type": "web_app"}

        def api(method, **params):
            nonlocal button
            if method == "getMe":
                return {"username": "SujetLiveBot"}
            if method == "getWebhookInfo":
                return {"url": WEBHOOK}
            if method in ("getMyCommands", "setMyCommands"):
                self.assertEqual(params["scope"], {"type": "all_private_chats"})
                language = params["language_code"]
                if method == "getMyCommands":
                    return menus[language]
                menus[language] = params["commands"]
                return True
            if method == "setChatMenuButton":
                self.assertEqual(menus, {"": COMMANDS, "ru": COMMANDS})
                button = params["menu_button"]
                return True
            if method == "getChatMenuButton":
                return button
            self.fail(f"Unexpected API request: {method}")

        set_menu(api)
        self.assertEqual(button, {"type": "commands"})
        self.assertEqual(COMMANDS, [
            {"command": name, "description": label} for name, label, _ in DESTINATIONS
        ])
        for item in COMMANDS:
            self.assertTrue(reply(update("/" + item["command"])))
            self.assertRegex(item["description"], "[А-Я]")

    def test_menu_requires_telegram_to_confirm_the_destination(self):
        def api(method, **params):
            if method == "getMe":
                return {"username": "SujetLiveBot"}
            if method == "getWebhookInfo":
                return {"url": WEBHOOK}
            if method == "getMyCommands":
                return COMMANDS
            if method == "setChatMenuButton":
                return True
            if method == "getChatMenuButton":
                return {"type": "web_app", "text": "Меню", "web_app": {"url": "https://example.org/"}}
            self.fail(f"Unexpected API request: {method}")

        with self.assertRaises(SystemExit):
            set_menu(api)

    def test_menu_stops_before_writing_if_webhook_is_missing(self):
        def api(method, **params):
            self.assertIn(method, ("getMe", "getWebhookInfo"))
            return {"username": "SujetLiveBot", "url": ""}

        with self.assertRaises(SystemExit):
            set_menu(api)

    def test_registration_protects_other_bots_and_existing_webhooks(self):
        for username, url in [("AnotherBot", ""), ("SujetLiveBot", "https://example.com/other")]:
            def api(method, **params):
                self.assertIn(method, ("getMe", "getWebhookInfo"))
                return {"username": username, "url": url}

            with self.assertRaises(SystemExit):
                register(api, "example")

    def test_registration_only_subscribes_to_messages(self):
        calls = []

        def api(method, **params):
            calls.append((method, params))
            return {"username": "SujetLiveBot", "url": WEBHOOK if len(calls) > 2 else ""}

        register(api, "example")
        self.assertEqual(calls[2], ("setWebhook", {
            "url": WEBHOOK, "secret_token": "example", "allowed_updates": ["message"]
        }))

    def test_start_clears_the_old_mini_app_keyboard(self):
        for command in ["/start", "/start source", "/start@SujetLiveBot"]:
            welcome = reply(update(command))
            self.assertEqual(welcome["method"], "sendMessage")
            self.assertEqual(welcome["chat_id"], 123)
            self.assertEqual(welcome["reply_markup"], {"remove_keyboard": True})
            self.assertIn("+7 985 999-80-09", welcome["text"])

    def test_booking_returns_the_same_number_as_the_program(self):
        message = reply(update("Забронировать стол"))
        self.assertEqual(message["method"], "sendMessage")
        self.assertEqual(message["chat_id"], 123)
        program = Path(__file__).parents[1] / "docs/tickets/program/index.html"
        number = re.search(r'href="tel:([+0-9]+)"', program.read_text())[1]
        self.assertEqual(re.sub(r"[^+0-9]", "", message["text"]), number)
        self.assertNotIn("reply_markup", message)

    def test_each_native_command_returns_only_its_mini_app_button(self):
        for command, label, url in DESTINATIONS:
            for suffix in ("", "@SujetLiveBot"):
                with self.subTest(command=command, suffix=suffix):
                    response = reply(update(f"/{command}{suffix}"))
                    self.assertEqual(response["reply_markup"], {
                        "inline_keyboard": [[{"text": label, "web_app": {"url": url}}]]
                    })

    def test_commands_work_even_when_the_reply_keyboard_is_hidden(self):
        self.assertEqual(reply(update("/table")), reply(update("Забронировать стол")))
        help_text = reply(update("/help"))["text"]
        for command in ["/start", "/table"]:
            self.assertIn(command, help_text)
        for name, label, _ in DESTINATIONS:
            self.assertIn(label, help_text)
            self.assertNotIn("/" + name, help_text)
        for command in ["/start", "/site", "/tickets", "/table", "/program", "/help"]:
            self.assertIsNone(reply(update(command, "group")))
            self.assertIsNone(reply(update(command + "@OtherBot")))

    def test_no_broadcasts(self):
        for event in [update("/start", "group"), update("/start@OtherBot"), update("/starter"),
                      update("Hello"), update("Забронировать стол", "channel"), {}]:
            self.assertIsNone(reply(event))

    def test_webhook_checks_authentication_and_ignores_pre_activation_messages(self):
        with HTTPServer(("127.0.0.1", 0), Webhook) as server:
            server.secret = b"example"
            server.activated = 100
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                def post(payload, secret="example"):
                    client = HTTPConnection(*server.server_address, timeout=3)
                    client.request("POST", "/telegram/updates", payload, {
                        "X-Telegram-Bot-Api-Secret-Token": secret})
                    response = client.getresponse()
                    return response.status, response.read()

                self.assertEqual(post(b"{}", "fake")[0], 403)
                self.assertEqual(post(b"invalid")[0], 400)
                self.assertEqual(post(json.dumps(update("/start", date=99))), (200, b""))
                self.assertEqual(post(json.dumps(update("Hello"))), (200, b""))
                status, body = post(json.dumps(update("/start")))
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body), reply(update("/start")))
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
