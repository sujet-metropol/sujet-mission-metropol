"""Private Telegram chat for SUJET. Telegram executes the returned Bot API method."""
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import secrets

BOOKING = "Забронировать стол"
TICKETS = "Купить билет"
TICKET_URL = "https://sujet.live/tickets/?telegram=1&tgWebAppStartParam=tickets"
PROGRAM_URL = "https://sujet.live/tickets/program/"
PHONE = "+7 985 999-80-09"


def reply(update):
    message = update.get("message", {})
    chat = message.get("chat", {})
    text = message.get("text", "").strip()
    if chat.get("type") != "private" or message.get("from", {}).get("is_bot") or not text:
        return None

    response = {"method": "sendMessage", "chat_id": chat["id"]}
    command = text.split()[0].lower().removesuffix("@sujetlivebot")
    if command == "/start":
        response["text"] = (
            "Добро пожаловать на вечер SUJET «Миссия Метрополь»!\n"
            "16 января · 19:00 · Шаляпин Бар\n\n"
            "Хотите забронировать стол или купить билет?"
        )
        response["reply_markup"] = {
            "keyboard": [
                [{"text": BOOKING}],
                [{"text": TICKETS, "web_app": {"url": TICKET_URL}}],
            ],
            "resize_keyboard": True,
        }
    elif text == BOOKING or command == "/table":
        response["text"] = f"Для бронирования депозитного стола позвоните по номеру\n{PHONE}"
    elif command in ("/tickets", "/program"):
        if command == "/tickets":
            response["text"] = "Нажмите «Купить билет», чтобы выбрать билеты на вечер «Миссия Метрополь»."
            label, url = TICKETS, TICKET_URL
        else:
            response["text"] = "16 января · Шаляпин Бар, отель «Метрополь»\nСбор гостей в 19:00, начало программы в 20:00."
            label, url = "Программа вечера", PROGRAM_URL
        response["reply_markup"] = {"inline_keyboard": [[{"text": label, "web_app": {"url": url}}]]}
    elif command == "/help":
        response["text"] = (
            "Нажмите на нужную команду или выберите её в меню рядом с полем сообщения.\n\n"
            "/tickets — выбрать и купить билеты\n"
            "/table — узнать телефон для бронирования стола\n"
            "/program — посмотреть программу вечера\n"
            "/start — вернуть кнопки покупки и бронирования"
        )
    else:
        return None
    return response


class Webhook(BaseHTTPRequestHandler):
    def log_message(self, *args):
        # Do not log request data or chat identifiers.
        pass

    def do_POST(self):
        supplied = self.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
        if not secrets.compare_digest(supplied.encode(), self.server.secret):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 65536:
                self.send_error(413)
                return
            update = json.loads(self.rfile.read(length))
            # Telegram may deliver old /start messages queued before activation.
            date = update.get("message", {}).get("date", 0)
            response = reply(update) if date >= self.server.activated else None
        except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
            self.send_error(400)
            return

        body = json.dumps(response, ensure_ascii=False).encode() if response else b""
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    credential = Path(os.environ["CREDENTIALS_DIRECTORY"]) / "webhook"
    activated, secret = credential.read_bytes().split()
    if len(secret) < 32:
        raise SystemExit("Missing webhook secret")
    with HTTPServer(("127.0.0.1", 8765), Webhook) as server:
        server.secret = secret
        server.activated = int(activated)
        server.serve_forever()
