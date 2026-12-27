"""카탈로그용 축소본을 다시 만든다. 원본 파일과 SVG 좌표는 변경하지 않는다."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "src/features/jarDesign"
OUT = ROOT / "thumbnails"
OUT.mkdir(exist_ok=True)


def thumbnail(source, destination, width):
    with Image.open(source) as image:
        height = round(image.height * width / image.width)
        image.resize((width, height), Image.Resampling.LANCZOS).save(
            destination, format="WEBP", quality=86, method=6
        )


if __name__ == "__main__":
    # 친구 원화는 기본 동작과 액자 동작이 좌우 두 칸으로 배치된다.
    for source in sorted((ROOT / "plush").glob("*.webp")):
        thumbnail(source, OUT / source.name, 768)
    for pose in ("friend", "frame"):
        thumbnail(ROOT / "pig" / (pose + ".webp"), OUT / ("pig-" + pose + ".webp"), 384)
