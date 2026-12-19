"""Extract page, text and vector geometry from PDF-compatible Illustrator files."""

import argparse
import json
from pathlib import Path

import pymupdf


def rect_values(rect):
    return [round(value, 3) for value in rect]


def read_illustrator(file):
    with file.open("rb") as stream:
        if not stream.read(1024).lstrip().startswith(b"%PDF-"):
            return {"status": "illustrator-native", "pages": []}

    with pymupdf.open(file, filetype="pdf") as document:
        if document.needs_pass:
            return {"status": "protected", "pages": []}
        pages = []
        for page in document:
            lines = []
            for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)["blocks"]:
                for line in block.get("lines", []):
                    spans = [
                        {
                            "text": span["text"],
                            "font": span["font"],
                            "sizePt": round(span["size"], 3),
                            "boundsPt": rect_values(span["bbox"]),
                            "color": span["color"],
                            "flags": span["flags"],
                        }
                        for span in line["spans"]
                    ]
                    lines.append({"direction": line["dir"], "boundsPt": rect_values(line["bbox"]), "spans": spans})
            drawings = page.get_drawings()
            pages.append({
                "number": page.number + 1,
                "rotation": page.rotation,
                "mediaBoxPt": rect_values(page.mediabox),
                "cropBoxPt": rect_values(page.cropbox),
                "trimBoxPt": rect_values(page.trimbox),
                "bleedBoxPt": rect_values(page.bleedbox),
                "imageCount": len(page.get_image_info()),
                "vectorCount": len(drawings),
                "straightSegmentsPt": [
                    [rect_values(item[1]), rect_values(item[2])]
                    for drawing in drawings
                    for item in drawing["items"]
                    if item[0] == "l"
                    and (abs(item[1].x - item[2].x) < 0.1 or abs(item[1].y - item[2].y) < 0.1)
                    and abs(item[1] - item[2]) >= 8
                ],
                "lines": lines,
            })
        return {"status": "pdf-compatible", "pages": pages}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    files = sorted(file for file in args.root.rglob("*") if file.suffix.casefold() == ".ai" and file.is_file())
    with args.output.open("w", encoding="utf-8") as out:
        for file in files:
            row = {"path": file.relative_to(args.root).as_posix()}
            try:
                row.update(read_illustrator(file))
            except (OSError, ValueError, RuntimeError) as error:
                row.update(status="read-error", error=str(error), pages=[])
            out.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Inspected {len(files)} Illustrator files")


if __name__ == "__main__":
    main()
