import io, httpx
from PIL import Image, ImageFilter, ImageStat

def main(rows, ctx):
    out = []
    for it in ctx.input["items"]:
        r = httpx.get(it["url"], timeout=60, follow_redirects=True)
        im = Image.open(io.BytesIO(r.content))
        W, H = im.size
        g = im.convert("L")
        # sharpness: variance of edge filter on a 800px copy
        t = g.copy(); t.thumbnail((800, 800))
        sharp = ImageStat.Stat(t.filter(ImageFilter.FIND_EDGES)).var[0]
        # crop to the drawing (dark pixels) with a small margin
        bw = g.point(lambda v: 255 if v < 200 else 0)
        box = bw.getbbox() or (0, 0, W, H)
        m = 12
        box = (max(0, box[0]-m), max(0, box[1]-m), min(W, box[2]+m), min(H, box[3]+m))
        c = g.crop(box)
        cw, ch = c.size
        c.thumbnail((1100, 1100), Image.LANCZOS)
        q = 92
        while True:
            buf = io.BytesIO(); c.save(buf, "JPEG", quality=q, optimize=True)
            if buf.tell() < 245000 or q <= 60: break
            q -= 4
        key = f"art_{it['n']:03d}_{it['code']}.jpg"
        ctx.save_file(key, buf.getvalue(), "image/jpeg")
        out.append({"n": it["n"], "code": it["code"], "orig_w": W, "orig_h": H, "crop_w": cw, "crop_h": ch,
                    "sharp": round(sharp, 1), "jpeg_q": q, "bytes": buf.tell(), "key": key})
    return out
