from types import SimpleNamespace
import json
import unittest
from unittest.mock import patch

from vercel.blob import BlobError, BlobNotFoundError

from app import CLIENT_ID_COOKIE, app, blob


class PaletteStorageTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        self.objects = {}

    def get_blob(self, pathname, *, access):
        self.assertEqual(access, "private")
        if pathname not in self.objects:
            raise BlobNotFoundError()
        return SimpleNamespace(body=self.objects[pathname])

    def put_blob(self, pathname, body, **options):
        self.objects[pathname] = body
        self.put_options = options

    def test_saves_and_restores_private_palette_per_browser(self):
        with patch.object(blob, "get_blob", side_effect=self.get_blob), patch.object(
            blob, "put_blob", side_effect=self.put_blob
        ):
            initial = self.client.get("/api/palette/state")
            self.assertEqual(initial.json["color"], "#3B82F6")

            response = self.client.post(
                "/api/palette/state",
                json={"color": "12ab34"},
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json["color"], "#12AB34")
            self.assertEqual(
                response.json["colors"],
                ["#12AB34", "#AB1289", "#8112AB", "#AB123C", "#12AB81"],
            )
            self.assertEqual(self.put_options["access"], "private")
            self.assertEqual(self.put_options["content_type"], "application/json")
            self.assertTrue(self.put_options["allow_overwrite"])
            self.assertEqual(self.put_options["cache_control_max_age"], 0)

            restored = self.client.get("/api/palette/state")
            self.assertEqual(restored.json, response.json)

            another_browser = app.test_client()
            other_state = another_browser.get("/api/palette/state")
            self.assertEqual(other_state.json["color"], "#3B82F6")

            client_id = self.client.get_cookie(CLIENT_ID_COOKIE).value
            stored_path = f"palette-states/{client_id}.json"
            self.assertEqual(
                json.loads(self.objects[stored_path]),
                {"color": "#12AB34", "colors": response.json["colors"]},
            )

    def test_add_color_stops_at_ten_colors(self):
        with patch.object(blob, "get_blob", side_effect=self.get_blob), patch.object(
            blob, "put_blob", side_effect=self.put_blob
        ):
            self.client.get("/api/palette/state")
            response = None
            for _ in range(5):
                response = self.client.post(
                    "/api/palette/state",
                    json={"action": "add_color"},
                )
                self.assertEqual(response.status_code, 200)

            self.assertEqual(len(response.json["colors"]), 10)
            self.assertEqual(response.json["colors"][0], "#3B82F6")

            rejected = self.client.post(
                "/api/palette/state",
                json={"action": "add_color"},
            )
            self.assertEqual(rejected.status_code, 409)
            self.assertEqual(
                self.client.get("/api/palette/state").json["colors"],
                response.json["colors"],
            )

    def test_color_change_rebuilds_harmony_and_preserves_added_count(self):
        with patch.object(blob, "get_blob", side_effect=self.get_blob), patch.object(
            blob, "put_blob", side_effect=self.put_blob
        ):
            self.client.get("/api/palette/state")
            for _ in range(3):
                self.client.post(
                    "/api/palette/state",
                    json={"action": "add_color"},
                )

            response = self.client.post(
                "/api/palette/state",
                json={"color": "#12AB34"},
            )

            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json["colors"]), 8)
            self.assertEqual(
                response.json["colors"][:5],
                ["#12AB34", "#AB1289", "#8112AB", "#AB123C", "#12AB81"],
            )

    def test_removes_last_added_color_but_keeps_five_base_colors(self):
        with patch.object(blob, "get_blob", side_effect=self.get_blob), patch.object(
            blob, "put_blob", side_effect=self.put_blob
        ):
            initial = self.client.get("/api/palette/state")
            added = self.client.post(
                "/api/palette/state",
                json={"action": "add_color"},
            )
            removed = self.client.post(
                "/api/palette/state",
                json={"action": "remove_last_color"},
            )

            self.assertEqual(len(added.json["colors"]), 6)
            self.assertEqual(removed.status_code, 200)
            self.assertEqual(removed.json["colors"], initial.json["colors"])

            rejected = self.client.post(
                "/api/palette/state",
                json={"action": "remove_last_color"},
            )
            self.assertEqual(rejected.status_code, 400)
            self.assertEqual(
                self.client.get("/api/palette/state").json["colors"],
                initial.json["colors"],
            )

    def test_rejects_invalid_color_without_writing_blob(self):
        with patch.object(blob, "put_blob") as put_blob:
            response = self.client.post(
                "/api/palette/state",
                json={"color": "not-a-color"},
            )

        self.assertEqual(response.status_code, 400)
        put_blob.assert_not_called()

    def test_returns_a_service_error_when_blob_is_unavailable(self):
        with patch.object(blob, "get_blob", side_effect=BlobError("unavailable")):
            with self.assertLogs("app", level="ERROR"):
                response = self.client.get("/api/palette/state")

        self.assertEqual(response.status_code, 502)
        self.assertEqual(
            response.json["error"],
            "Не удалось получить доступ к облачному хранилищу палитр.",
        )


if __name__ == "__main__":
    unittest.main()
