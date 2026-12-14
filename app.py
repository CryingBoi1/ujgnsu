from colorsys import rgb_to_hls
from pathlib import Path
from uuid import uuid4
import json
import re

from flask import Flask, jsonify, request, send_from_directory


APP_ROOT = Path(__file__).resolve().parent
FAVORITES_FILE = APP_ROOT / "favorites.json"

app = Flask(__name__, static_folder="src", static_url_path="/src")

HARMONY_OFFSETS = [0, 180, 150, 210, 30]
HEX_PATTERN = re.compile(r"^#[0-9A-Fa-f]{6}$")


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


def load_favorites():
    if not FAVORITES_FILE.exists():
        return []
    try:
        favorites = json.loads(FAVORITES_FILE.read_text(encoding="utf-8"))
        if not isinstance(favorites, list):
            return []
        return favorites
    except (json.JSONDecodeError, OSError):
        return []


def save_favorites(favorites):
    FAVORITES_FILE.write_text(
        json.dumps(favorites, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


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


@app.get("/api/favorites")
def get_favorites():
    return jsonify(load_favorites())


@app.post("/api/favorites")
def create_favorite():
    data = request.get_json(silent=True) or {}
    colors = data.get("colors")
    if (
        not isinstance(colors, list)
        or len(colors) != len(HARMONY_OFFSETS)
        or any(normalize_hex(color) is None for color in colors)
    ):
        return jsonify({"error": "Некорректная палитра."}), 400

    normalized_colors = [normalize_hex(color) for color in colors]
    favorites = load_favorites()
    favorite = {"id": str(uuid4()), "colors": normalized_colors}
    favorites.insert(0, favorite)
    save_favorites(favorites)
    return jsonify(favorite), 201


@app.delete("/api/favorites/<favorite_id>")
def delete_favorite(favorite_id):
    favorites = load_favorites()
    updated = [item for item in favorites if item.get("id") != favorite_id]
    if len(updated) == len(favorites):
        return jsonify({"error": "Палитра не найдена."}), 404
    save_favorites(updated)
    return jsonify({"deleted": True})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
