from pathlib import Path

from PIL import Image, ImageSequence


WIDTH = 128
HEIGHT = 78
FRAME_STRIDE = 2
BACKGROUND = "#f4f1f8"
ASSET_ROOT = Path(__file__).resolve().parents[1] / "assets"
ANIMATIONS = (
    ("copywriting-bunny-dig.gif", "copywriting-bunny-dig-loading.gif"),
    ("copywriting-archive-cat.gif", "copywriting-archive-cat-loading.gif"),
)


def build_loading_gif(source_path, output_path):
    source = Image.open(source_path)
    frames = []
    for index in range(getattr(source, "n_frames", 1)):
        source.seek(index)
        rgba = source.convert("RGBA").resize((WIDTH, HEIGHT), Image.Resampling.NEAREST)
        rgb = Image.new("RGB", rgba.size, BACKGROUND)
        rgb.paste(rgba, mask=rgba.getchannel("A"))
        transparent = rgba.getchannel("A").point(lambda alpha: 255 if alpha < 128 else 0)
        frames.append((rgb, transparent, source.info.get("duration", 90)))

    palette_seed = Image.new("RGB", (WIDTH, HEIGHT * len(frames)), BACKGROUND)
    for index, (rgb, _, _) in enumerate(frames):
        palette_seed.paste(rgb, (0, index * HEIGHT))
    palette = palette_seed.quantize(colors=255, method=Image.Quantize.FASTOCTREE,
                                    dither=Image.Dither.NONE)

    indexed_frames = []
    durations = []
    for start in range(0, len(frames), FRAME_STRIDE):
        rgb, transparent, _ = frames[start]
        duration = sum(item[2] for item in frames[start:start + FRAME_STRIDE])
        indexed = rgb.quantize(palette=palette, dither=Image.Dither.NONE)
        indexed.paste(255, (0, 0), transparent)
        indexed_frames.append(indexed)
        durations.append(duration)

    indexed_frames[0].save(
        output_path,
        save_all=True,
        append_images=indexed_frames[1:],
        duration=durations,
        loop=0,
        transparency=255,
        disposal=2,
        optimize=True,
    )


def main():
    for source_name, output_name in ANIMATIONS:
        source_path = ASSET_ROOT / source_name
        output_path = ASSET_ROOT / output_name
        build_loading_gif(source_path, output_path)
        print(f"Wrote {output_path.name} ({output_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
