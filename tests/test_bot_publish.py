"""Check the restricted publisher's update and recovery without contacting the VPS."""
from pathlib import Path
import runpy
import unittest
from unittest.mock import Mock, call, patch

from bot.telegram_bot import reply
from tools.connect_bot import check_route

publisher = runpy.run_path(str(Path(__file__).parents[1] / "deploy/sujet-bot-publish"))


class BotPublishTest(unittest.TestCase):
    def test_handler_and_deployment_checks_agree(self):
        replies = {command: reply({"message": {"chat": {"type": "private", "id": 1}, "text": command}})
                   for command in publisher["COMMANDS"]}
        check_route(replies)
        button = replies["/tickets"]["reply_markup"]["inline_keyboard"][0][0]
        # A normal link to the same page would leave the Mini App.
        original = button.pop("web_app")["url"]
        button["url"] = original
        with self.assertRaises(SystemExit):
            check_route(replies)
        del button["url"]
        button["web_app"] = {"url": "https://example.org"}
        with self.assertRaises(SystemExit):
            check_route(replies)

    def test_failed_activation_reinstalls_the_previous_file(self):
        publish = publisher["publish"]
        previous = Mock()
        previous.read_bytes.return_value = b"previous"
        install = Mock(side_effect=[ValueError("Invalid reply"), None])
        with patch.dict(publish.__globals__, BOT=previous, fetch=lambda: ("revision", b"new"), install=install):
            with self.assertRaisesRegex(ValueError, "Invalid reply"):
                publish()
        self.assertEqual(install.call_args_list, [call(b"new"), call(b"previous")])

    def test_unchanged_handler_only_runs_checks(self):
        publish = publisher["publish"]
        previous = Mock()
        previous.read_bytes.return_value = b"same"
        install, check = Mock(), Mock()
        with patch.dict(publish.__globals__, BOT=previous, fetch=lambda: ("revision", b"same"),
                        install=install, check=check):
            publish()
        check.assert_called_once_with()
        install.assert_not_called()
