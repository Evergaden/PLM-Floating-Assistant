from pathlib import Path

from PIL import Image, ImageDraw


WIDTH = 128
HEIGHT = 78
FRAME_COUNT = 102
FRAME_DURATION = 70
PREVIEW_ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = PREVIEW_ROOT / "assets"
CHARACTER_PATH = ASSET_ROOT / "copywriting-librarian-v2-character.png"
OUTPUT_PATH = ASSET_ROOT / "copywriting-librarian-v2.gif"

INK = "#55435f"
SHELF = "#87749a"
SHELF_LIGHT = "#cbb9d7"
PAPER = "#f5eff8"
FLOOR = "#eeeaf4"
PALETTE_COLORS = [
    INK, SHELF, SHELF_LIGHT, PAPER, FLOOR, "#efb16f", "#d98c9d",
    "#86c9bd", "#b19bd5", "#718dc3", "#fff0cd", "#e2d6ea",
    "#fff9f0", "#6582c1", "#4162a5", "#f6d69a",
]


def draw_archive(draw):
    draw.rectangle((0, 67, WIDTH - 1, HEIGHT - 1), fill=FLOOR)
    draw.rectangle((7, 66, 45, 68), fill="#ddd4e7")
    draw.rectangle((84, 66, 122, 68), fill="#ddd4e7")

    for left, right, top in ((5, 43, 17), (86, 124, 15)):
        draw.rectangle((left, top, right, 62), fill=SHELF_LIGHT, outline=INK)
        draw.rectangle((left + 3, top + 3, right - 3, 59), fill=PAPER)
        for shelf_y in (top + 15, top + 29, top + 42):
            if shelf_y < 59:
                draw.rectangle((left + 2, shelf_y, right - 2, shelf_y + 2), fill=SHELF)

    file_colors = ["#efb16f", "#d98c9d", "#86c9bd", "#b19bd5", "#718dc3"]
    for row, shelf_y in enumerate((21, 36, 50)):
        for column in range(5):
            left = 10 + column * 6
            height = 7 + (column + row) % 3
            top = shelf_y + 7 - height
            draw.rectangle((left, top, left + 3, shelf_y + 1),
                           fill=file_colors[(column + row) % len(file_colors)], outline=INK)
            draw.rectangle((left + 1, top + 2, left + 2, top + 3), fill="#fff0cd")

        for column in range(5):
            left = 91 + column * 6
            height = 7 + (column * 2 + row) % 3
            top = shelf_y + 7 - height
            draw.rectangle((left, top, left + 3, shelf_y + 1),
                           fill=file_colors[(column + row + 2) % len(file_colors)], outline=INK)
            draw.rectangle((left + 1, top + 2, left + 2, top + 3), fill="#fff0cd")

def draw_word(draw, x, y):
    draw.polygon(((x, y), (x + 8, y), (x + 12, y + 4),
                  (x + 12, y + 15), (x, y + 15)),
                 fill="#e4edff", outline="#4162a5")
    draw.polygon(((x + 8, y + 1), (x + 8, y + 4), (x + 11, y + 4)),
                 fill="#b6c9ed")
    draw.rectangle((x + 2, y + 6, x + 6, y + 11), fill="#5276b9")
    draw.line((x + 2, y + 7, x + 3, y + 10, x + 4, y + 7,
               x + 5, y + 10, x + 6, y + 7), fill="#ffffff", width=1)


def draw_sparkle(draw, x, y, size=2):
    draw.line((x - size, y, x + size, y), fill="#fff0cd", width=1)
    draw.line((x, y - size, x, y + size), fill="#fff0cd", width=1)
    draw.point((x, y), fill="#ffffff")


def rabbit_position(frame):
    if frame < 28:
        return round(-40 + 76 * frame / 28), "hop"
    if frame < 44:
        return 36, "search"
    if frame < 60:
        progress = (frame - 44) / 16
        return round(36 + 14 * progress), "hop"
    if frame < 70:
        return 50, "search"
    if frame < 82:
        return 50, "found"
    progress = min((frame - 82) / 19, 1)
    return round(50 + 86 * progress), "leave"


def make_frame(frame, rabbit):
    canvas = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    draw_archive(draw)

    x, action = rabbit_position(frame)
    hop_cycle = (0, 1, 2, 3, 2, 1, 0, 0)
    hop = hop_cycle[frame % len(hop_cycle)] if action == "hop" else (frame // 8 % 2)
    y = 66 - rabbit.height - hop

    if -rabbit.width < x < WIDTH:
        shadow_left = max(4, x + 4)
        shadow_right = min(WIDTH - 5, x + rabbit.width - 2)
        if shadow_left < shadow_right:
            draw.ellipse((shadow_left, 67, shadow_right, 68), fill="#d8cfe1")
        canvas.alpha_composite(rabbit, (x, y))

    if action == "search" and frame % 8 in (0, 1, 2):
        draw_sparkle(draw, x + rabbit.width + 2, y + 22, 2)

    if 70 <= frame < 82:
        progress = (frame - 70) / 11
        draw_word(draw, 100, round(43 - 24 * progress))
        if frame >= 75:
            draw_sparkle(draw, 114, 28 - (frame - 75) // 2, 1)
    elif frame >= 82 and x < WIDTH:
        document_y = y + 3
        draw_word(draw, x + rabbit.width + 5, document_y)
        if frame % 6 < 2:
            draw_sparkle(draw, x + rabbit.width + 16, document_y - 2, 1)

    return canvas


def main():
    original = Image.open(CHARACTER_PATH).convert("RGBA")
    bounds = original.getchannel("A").getbbox()
    character = original.crop(bounds).resize((42, 48), Image.Resampling.LANCZOS)

    palette_seed_rgba = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw_archive(ImageDraw.Draw(palette_seed_rgba))
    palette_seed_rgba.alpha_composite(character, (43, 15))
    palette_seed = Image.new("RGB", (WIDTH, HEIGHT), "#f4f1f8")
    palette_seed.paste(palette_seed_rgba, mask=palette_seed_rgba.getchannel("A"))
    palette = palette_seed.quantize(colors=255, method=Image.Quantize.FASTOCTREE,
                                   dither=Image.Dither.NONE)

    frames = []
    for index in range(FRAME_COUNT):
        rgba = make_frame(index, character)
        rgb = Image.new("RGB", rgba.size, "#f4f1f8")
        rgb.paste(rgba, mask=rgba.getchannel("A"))
        indexed = rgb.quantize(palette=palette, dither=Image.Dither.NONE)
        transparency = rgba.getchannel("A").point(
            lambda alpha: 255 if alpha < 128 else 0
        )
        indexed.paste(255, (0, 0), transparency)
        indexed.info["transparency"] = 255
        frames.append(indexed.resize((WIDTH * 2, HEIGHT * 2), Image.Resampling.NEAREST))

    frames[0].save(OUTPUT_PATH, save_all=True, append_images=frames[1:],
                   duration=FRAME_DURATION, loop=0, transparency=255,
                   disposal=2, optimize=True)


if __name__ == "__main__":
    main()
