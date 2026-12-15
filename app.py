from colorsys import rgb_to_hls
from pathlib import Path
import re

from flask import Flask, jsonify, request, send_from_directory


APP_ROOT = Path(__file__).resolve().parent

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


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
