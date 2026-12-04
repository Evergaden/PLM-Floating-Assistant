from pathlib import Path

from PIL import Image, ImageDraw


WIDTH = 128
HEIGHT = 78
FRAME_COUNT = 102
FRAME_DURATION = 70
PREVIEW_ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = PREVIEW_ROOT / "assets"
CHARACTER_PATH = ASSET_ROOT / "copywriting-bunny-dig-character.png"
OUTPUT_PATH = ASSET_ROOT / "copywriting-bunny-dig.gif"


def draw_folder(draw, x, bottom, folder_width, folder_height, color):
    top = bottom - folder_height
    draw.polygon(
        [
            (x, top + 4), (x + 6, top + 4), (x + 9, top),
            (x + 17, top), (x + 20, top + 4),
            (x + folder_width, top + 4), (x + folder_width, bottom), (x, bottom),
        ],
        fill=color,
        outline="#594760",
    )
    draw.line((x + 2, bottom - 4, x + folder_width - 2, bottom - 4), fill="#fff0d2", width=1)
    draw.rectangle((x + 4, top + 7, x + min(folder_width - 4, 11), top + 9), fill="#fff7e8")


def draw_archive(draw):
    draw.rectangle((0, 66, WIDTH - 1, HEIGHT - 1), fill="#f0edf6")
    draw.rectangle((4, 69, 124, 70), fill="#ddd4e8")

    draw_folder(draw, 7, 66, 38, 17, "#a98fc2")
    draw_folder(draw, 14, 58, 31, 13, "#e6b16f")
    draw_folder(draw, 20, 51, 25, 10, "#7fc3b4")

    draw_folder(draw, 87, 66, 36, 18, "#d98d9d")
    draw_folder(draw, 91, 57, 31, 13, "#7394c9")
    draw_folder(draw, 96, 50, 25, 10, "#b39bd4")
    draw_folder(draw, 54, 65, 20, 9, "#e7c884")

    draw.ellipse((68, 61, 96, 70), fill="#5a465f", outline="#46364e", width=1)
    draw.ellipse((73, 62, 92, 68), fill="#33283a")
    draw.line((67, 63, 73, 61, 79, 60), fill="#cbb9d7", width=2)
    draw.line((88, 60, 94, 61, 98, 64), fill="#cbb9d7", width=2)


def draw_carrot(draw, x, y):
    draw.polygon([(x + 5, y + 5), (x + 15, y + 4), (x + 12, y + 16), (x + 8, y + 20)],
                 fill="#f0a24f", outline="#a95743")
    draw.line((x + 7, y + 9, x + 12, y + 8), fill="#ffd37f", width=1)
    draw.line((x + 8, y + 13, x + 11, y + 12), fill="#d98243", width=1)
    draw.polygon([(x + 8, y + 5), (x + 5, y), (x + 9, y + 3), (x + 11, y - 1),
                  (x + 12, y + 4), (x + 16, y + 1), (x + 14, y + 6)],
                 fill="#72b88c", outline="#49795f")


def draw_word(draw, x, y):
    draw.polygon(((x, y), (x + 8, y), (x + 12, y + 4),
                  (x + 12, y + 15), (x, y + 15)),
                 fill="#e4edff", outline="#4162a5")
    draw.polygon(((x + 8, y + 1), (x + 8, y + 4), (x + 11, y + 4)), fill="#b6c9ed")
    draw.rectangle((x + 2, y + 6, x + 6, y + 11), fill="#5276b9")
    draw.line((x + 2, y + 7, x + 3, y + 10, x + 4, y + 7,
               x + 5, y + 10, x + 6, y + 7), fill="#ffffff", width=1)


def draw_dirt(draw, x, y, phase):
    offset = phase % 4
    draw.polygon([(x - 3, y + 2), (x, y - 2 - offset), (x + 3, y + 1)], fill="#c5a4bb")
    draw.rectangle((x + 5, y - 1 - offset, x + 7, y + 1 - offset), fill="#e8c98a")
    draw.polygon([(x + 10, y + 3), (x + 13, y - offset), (x + 15, y + 3)], fill="#a58ab7")


def rabbit_position(frame):
    if frame < 18:
        return round(-52 + 92 * frame / 18), "hop"
    if frame < 50:
        return 40, "dig"
    if frame < 62:
        return 40, "carrot"
    if frame < 82:
        return 40, "document"
    progress = min((frame - 82) / 19, 1)
    return round(40 + 90 * progress), "leave"


def make_frame(frame, rabbit):
    canvas = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    draw_archive(draw)

    x, action = rabbit_position(frame)
    jump_cycle = (0, 1, 2, 3, 2, 1, 0, 0)
    if action == "hop" or action == "leave":
        jump = jump_cycle[frame % len(jump_cycle)]
    elif action == "dig":
        jump = (0, 1, 2, 1)[frame % 4]
    else:
        jump = 0
    y = 65 - rabbit.height - jump

    if -rabbit.width < x < WIDTH:
        shadow_left = max(3, x + 5)
        shadow_right = min(WIDTH - 4, x + rabbit.width - 3)
        if shadow_left < shadow_right:
            draw.ellipse((shadow_left, 68, shadow_right, 69), fill="#d8cfe1")
        canvas.alpha_composite(rabbit, (x, y))

    if action == "dig":
        if frame % 6 in (0, 1, 2, 3):
            draw_dirt(draw, 76, 61, frame)
    elif 50 <= frame < 62:
        progress = (frame - 50) / 11
        carrot_y = round(62 - 17 * progress)
        draw_carrot(draw, 77, carrot_y)
        if frame >= 55:
            draw_dirt(draw, 76, 60, frame)
    elif 62 <= frame < 82:
        draw_carrot(draw, 77, 57)
        progress = (frame - 62) / 19
        word_y = round(54 - 25 * progress)
        draw_word(draw, 85, word_y)
        if frame >= 72 and frame % 3 == 0:
            draw.line((98, word_y + 5, 102, word_y + 5), fill="#ffe18f", width=1)
            draw.line((100, word_y + 3, 100, word_y + 7), fill="#ffe18f", width=1)
    elif frame >= 82 and x < WIDTH:
        draw_carrot(draw, 77, 57)
        draw_word(draw, x + 34, y + 22)
        if frame % 6 < 2:
            draw.line((x + 48, y + 19, x + 52, y + 19), fill="#ffe18f", width=1)
            draw.line((x + 50, y + 17, x + 50, y + 21), fill="#ffe18f", width=1)

    return canvas


def main():
    original = Image.open(CHARACTER_PATH).convert("RGBA")
    bounds = original.getchannel("A").getbbox()
    character = original.crop(bounds).resize((50, 45), Image.Resampling.LANCZOS)

    palette_seed_rgba = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw_archive(ImageDraw.Draw(palette_seed_rgba))
    palette_seed_rgba.alpha_composite(character, (39, 18))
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
