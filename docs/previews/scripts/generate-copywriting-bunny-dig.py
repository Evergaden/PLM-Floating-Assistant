from math import hypot
from pathlib import Path

from PIL import Image, ImageDraw


WIDTH = 128
HEIGHT = 78
FRAME_COUNT = 72
FRAME_DURATION = 85
PREVIEW_ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = PREVIEW_ROOT / "assets"
CHARACTER_PATH = ASSET_ROOT / "copywriting-bunny-dig-character.png"
OUTPUT_PATH = ASSET_ROOT / "copywriting-bunny-dig.gif"


def draw_leaf(draw, x, y, direction, color):
    if direction < 0:
        points = [(x, y), (x - 5, y - 4), (x - 3, y + 1), (x, y + 2)]
    else:
        points = [(x, y), (x + 5, y - 4), (x + 3, y + 1), (x, y + 2)]
    draw.polygon(points, fill=color, outline="#638359")


def draw_plant(draw, x, base, height=8):
    top = base - height
    draw.line((x, base, x, top + 2), fill="#638359", width=1)
    draw_leaf(draw, x, top + 3, -1, "#86b96e")
    draw_leaf(draw, x, top + 1, 1, "#75aa68")
    draw_leaf(draw, x, top + 5, -1, "#9bc779")


def draw_garden(draw):
    draw.rectangle((0, 0, WIDTH - 1, HEIGHT - 1), fill="#f4f1f8")
    draw.rectangle((0, 50, WIDTH - 1, 67), fill="#dfeacb")
    draw.polygon([(0, 56), (127, 53), (127, 66), (0, 68)], fill="#b78a70")
    draw.line((0, 58, 127, 55), fill="#d0a582", width=2)
    draw.line((0, 64, 127, 62), fill="#9b725f", width=1)
    draw.polygon([(0, 67), (127, 64), (127, 77), (0, 77)], fill="#a9c98f")
    draw.line((0, 70, 127, 68), fill="#c5dca8", width=2)
    draw.line((3, 76, 125, 73), fill="#90b67b", width=1)

    for x, base, height in ((7, 60, 8), (17, 63, 7), (24, 59, 6),
                            (103, 59, 7), (113, 62, 9), (122, 58, 6)):
        draw_plant(draw, x, base, height)

    draw.ellipse((70, 61, 87, 69), fill="#9a6c59")
    draw.ellipse((74, 64, 84, 68), fill="#564658")
    draw.line((28, 60, 34, 60), fill="#d9b08d", width=1)
    draw.line((96, 58, 101, 58), fill="#d9b08d", width=1)
    draw.ellipse((4, 67, 30, 69), fill="#8eab77")
    draw.ellipse((99, 66, 126, 68), fill="#8eab77")


def draw_carrot(draw, x, y):
    draw.polygon([(x + 5, y + 3), (x + 13, y + 3), (x + 11, y + 11), (x + 8, y + 15)],
                 fill="#f0a24f", outline="#a95743")
    draw.line((x + 7, y + 7, x + 11, y + 7), fill="#ffd37f", width=1)
    draw.line((x + 8, y + 10, x + 10, y + 10), fill="#d98243", width=1)
    draw.polygon([(x + 7, y + 4), (x + 4, y - 1), (x + 8, y + 1), (x + 10, y - 3),
                  (x + 11, y + 3), (x + 15, y), (x + 13, y + 5)],
                 fill="#72b88c", outline="#49795f")


def draw_word(draw, x, y):
    draw.polygon(((x, y), (x + 8, y), (x + 12, y + 4),
                  (x + 12, y + 15), (x, y + 15)),
                 fill="#e4edff", outline="#4162a5")
    draw.polygon(((x + 8, y + 1), (x + 8, y + 4), (x + 11, y + 4)), fill="#b6c9ed")
    draw.rectangle((x + 2, y + 6, x + 6, y + 11), fill="#5276b9")
    draw.line((x + 2, y + 7, x + 3, y + 10, x + 4, y + 7,
               x + 5, y + 10, x + 6, y + 7), fill="#ffffff", width=1)


def draw_shovel(draw, hand, tip):
    hx, hy = hand
    tx, ty = tip
    dx, dy = tx - hx, ty - hy
    length = max(hypot(dx, dy), 1)
    ux, uy = dx / length, dy / length
    nx, ny = -uy, ux
    blade_base = (tx - ux * 6, ty - uy * 6)
    blade_left = (blade_base[0] + nx * 3, blade_base[1] + ny * 3)
    blade_right = (blade_base[0] - nx * 3, blade_base[1] - ny * 3)
    draw.line((hx, hy, blade_base[0], blade_base[1]), fill="#684c56", width=3)
    draw.line((hx, hy, blade_base[0], blade_base[1]), fill="#d5a66f", width=1)
    draw.polygon((tip, blade_left, blade_right), fill="#d7d1d8", outline="#685766")
    draw.line((blade_base[0], blade_base[1], tx, ty), fill="#f5edf3", width=1)


def make_frame(frame, rabbit):
    canvas = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    draw_garden(draw)

    rabbit_x = 37
    rabbit_y = 65 - rabbit.height
    draw.ellipse((rabbit_x + 6, 65, rabbit_x + rabbit.width - 5, 67), fill="#c8c2ce")
    canvas.alpha_composite(rabbit, (rabbit_x, rabbit_y))

    # The rabbit stays fixed; the shovel is the only moving part.
    hand = (rabbit_x + 36, rabbit_y + 31)
    shovel_tips = ((77, 65), (80, 59), (83, 56), (84, 59), (81, 64), (77, 65))
    tip = shovel_tips[frame % len(shovel_tips)] if frame < 54 else shovel_tips[-1]
    draw_shovel(draw, hand, tip)

    if frame >= 54:
        draw_carrot(draw, 76, 53)
    if frame >= 64:
        draw_word(draw, 91, 52)
    return canvas


def prepare_character(original):
    bounds = original.getchannel("A").getbbox()
    sprite = original.crop(bounds).resize((50, 45), Image.Resampling.NEAREST)
    alpha = sprite.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
    colors = sprite.convert("RGB").quantize(
        colors=16,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.NONE,
    ).convert("RGB").convert("RGBA")
    colors.putalpha(alpha)
    return colors


def main():
    original = Image.open(CHARACTER_PATH).convert("RGBA")
    character = prepare_character(original)

    palette_seed_rgba = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw_garden(ImageDraw.Draw(palette_seed_rgba))
    palette_seed_rgba.alpha_composite(character, (37, 20))
    draw_shovel(ImageDraw.Draw(palette_seed_rgba), (73, 51), (83, 56))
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
        transparency = rgba.getchannel("A").point(lambda alpha: 255 if alpha < 128 else 0)
        indexed.paste(255, (0, 0), transparency)
        frames.append(indexed.resize((WIDTH * 2, HEIGHT * 2), Image.Resampling.NEAREST))

    frames[0].save(OUTPUT_PATH, save_all=True, append_images=frames[1:],
                   duration=FRAME_DURATION, loop=0, transparency=255,
                   disposal=2, optimize=True)


if __name__ == "__main__":
    main()
