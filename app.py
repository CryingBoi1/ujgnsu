from contextlib import closing
from colorsys import rgb_to_hls
import json
from pathlib import Path
import re
import sqlite3
from uuid import uuid4

from flask import Flask, jsonify, request, send_from_directory


APP_ROOT = Path(__file__).resolve().parent
PALETTE_DATABASE = APP_ROOT / "palette_states.sqlite3"

app = Flask(__name__, static_folder="src", static_url_path="/src")

HARMONY_OFFSETS = [0, 180, 150, 210, 30]
HEX_PATTERN = re.compile(r"^#[0-9A-Fa-f]{6}$")
CLIENT_ID_PATTERN = re.compile(r"^[0-9a-f]{32}$")
CLIENT_ID_COOKIE = "colorpicker_client_id"
DEFAULT_COLOR = "#3B82F6"


def normalize_hex(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    if not value.startswith("#"):
        value = f"#{value}"
    return value.upper() if HEX_PATTERN.fullmatch(value) else None


def hex_to_rgb(hex_value):
    hex_value = normalize_hex(hex_value)
    if hex_value is None:
        raise ValueError("Невозможно преобразовать некорректный HEX-код.")
    value = hex_value[1:]
    return (
        int(value[0:2], 16),
        int(value[2:4], 16),
        int(value[4:6], 16),
    )


def hls_to_hex(hue, lightness, saturation):
    red, green, blue = colorsys_hls_to_rgb(hue / 360, lightness / 100, saturation / 100)
    return "#{:02X}{:02X}{:02X}".format(
        round(red * 255),
        round(green * 255),
        round(blue * 255),
    )


def colorsys_hls_to_rgb(hue, lightness, saturation):
    from colorsys import hls_to_rgb

    return hls_to_rgb(hue, lightness, saturation)


def rgb_to_hls_values(red, green, blue):
    hue, lightness, saturation = rgb_to_hls(red / 255, green / 255, blue / 255)
    return hue * 360, saturation * 100, lightness * 100


def get_palette(hex_value):
    normalized = normalize_hex(hex_value)
    if normalized is None:
        raise ValueError("Введите HEX-код из 6 символов.")

    hue, saturation, lightness = rgb_to_hls_values(*hex_to_rgb(normalized))
    colors = []
    for index, offset in enumerate(HARMONY_OFFSETS):
        if index == 0:
            colors.append(normalized)
        else:
            colors.append(hls_to_hex(hue + offset, lightness, saturation))
    return colors


def get_text_color(hex_value):
    red, green, blue = hex_to_rgb(hex_value)
    luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255
    return "#172033" if luminance > 0.55 else "#FFFFFF"


def load_palette_state(client_id):
    with closing(sqlite3.connect(PALETTE_DATABASE)) as connection:
        with connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS palette_states (
                    client_id TEXT PRIMARY KEY,
                    color TEXT NOT NULL,
                    colors TEXT NOT NULL
                )
                """
            )
            row = connection.execute(
                "SELECT color, colors FROM palette_states WHERE client_id = ?",
                (client_id,),
            ).fetchone()

    if row is None:
        color = DEFAULT_COLOR
        colors = get_palette(color)
    else:
        color = normalize_hex(row[0])
        colors = json.loads(row[1])
        if (
            color is None
            or not isinstance(colors, list)
            or len(colors) != len(HARMONY_OFFSETS)
            or any(normalize_hex(value) is None for value in colors)
        ):
            raise ValueError("Сохранённая палитра повреждена.")
        colors = [normalize_hex(value) for value in colors]

    return {
        "color": color,
        "colors": colors,
        "textColors": [get_text_color(value) for value in colors],
    }


def save_palette_state(client_id, color):
    colors = get_palette(color)
    with closing(sqlite3.connect(PALETTE_DATABASE)) as connection:
        with connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS palette_states (
                    client_id TEXT PRIMARY KEY,
                    color TEXT NOT NULL,
                    colors TEXT NOT NULL
                )
                """
            )
            connection.execute(
                """
                INSERT INTO palette_states (client_id, color, colors)
                VALUES (?, ?, ?)
                ON CONFLICT(client_id) DO UPDATE SET
                    color = excluded.color,
                    colors = excluded.colors
                """,
                (client_id, color, json.dumps(colors)),
            )
    return colors


def get_client_id():
    client_id = request.cookies.get(CLIENT_ID_COOKIE, "")
    if CLIENT_ID_PATTERN.fullmatch(client_id):
        return client_id, False
    return uuid4().hex, True


def set_client_cookie(response, client_id, is_new_client):
    if is_new_client:
        response.set_cookie(
            CLIENT_ID_COOKIE,
            client_id,
            max_age=60 * 60 * 24 * 365,
            httponly=True,
            secure=request.is_secure,
            samesite="Lax",
            path="/",
        )
    return response


@app.get("/")
def index():
    return send_from_directory(APP_ROOT, "index.html")


@app.get("/api/palette")
def palette_api():
    hex_value = request.args.get("hex", "")
    try:
        colors = get_palette(hex_value)
        return jsonify({
            "colors": colors,
            "textColors": [get_text_color(color) for color in colors],
        })
    except ValueError as error:
        return jsonify({"error": str(error)}), 400


@app.get("/api/palette/state")
def get_palette_state_api():
    client_id, is_new_client = get_client_id()
    response = jsonify(load_palette_state(client_id))
    return set_client_cookie(response, client_id, is_new_client)


@app.post("/api/palette/state")
def save_palette_state_api():
    data = request.get_json(silent=True)
    color = normalize_hex(data.get("color")) if isinstance(data, dict) else None
    if color is None:
        return jsonify({"error": "Введите HEX-код из 6 символов."}), 400

    client_id, is_new_client = get_client_id()
    colors = save_palette_state(client_id, color)
    response = jsonify({
        "color": color,
        "colors": colors,
        "textColors": [get_text_color(value) for value in colors],
    })
    return set_client_cookie(response, client_id, is_new_client)


@app.errorhandler(sqlite3.Error)
def handle_palette_storage_error(error):
    app.logger.exception("Не удалось получить доступ к локальному хранилищу палитр.")
    return jsonify({"error": "Не удалось получить доступ к локальному хранилищу палитр."}), 500


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
