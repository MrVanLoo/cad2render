"""Reads test-card.gif, which src/motion/gif.ts wrote, with Pillow, and checks every pixel and time.

gif.test.ts fails if the booth would write a different file. To write a new one after a change to gif.ts, run
WRITE_VECTORS=1 pnpm -C booth exec vitest run src/motion/gif.test.ts, then this test.
"""

from pathlib import Path

from PIL import Image

W, H, COLORS = 96, 80, 255
CARD = Path(__file__).with_name("test-card.gif")


def color(k: int) -> tuple[int, int, int]:
    return 36 * (k % 8), 36 * ((k >> 3) % 8), 85 * (k >> 6)


def expected() -> list[list[int]]:
    seed, noise = 1, []
    for _ in range(W * H):
        seed = (seed * 1103515245 + 12345) % 2**32
        noise.append((seed >> 16) % COLORS)
    patch = list(noise)
    for y in range(20, 30):
        for x in range(40, 60):
            patch[y * W + x] = 7
    slope = [(x + y) % COLORS for y in range(H) for x in range(W)]
    return [noise, patch, patch, slope]


def test_pillow_reads_the_booths_gif() -> None:
    with Image.open(CARD) as im:
        assert im.size == (W, H)
        assert im.info["loop"] == 0  # for ever
        frames, times = [], []
        for n in range(im.n_frames):
            im.seek(n)
            times.append(im.info["duration"])
            frames.append(im.convert("RGB").tobytes())
    assert times == [50, 50, 120, 3000]
    want = [b"".join(bytes(color(k)) for k in frame) for frame in expected()]
    assert frames == want
