"""Build the shop catalogue from the client's product sheet + the photo audit.

Usage:  python3 tools/build_catalog.py

Reads:
  source/product-sheet.xlsx   client's sheet (107 designs, 19,581 SKUs)
  source/image-audit.json     verified photo matches (design + fit + colour)

Writes:
  site/assets/catalog.json    every design, with active=true only where a verified photo exists
  site/api/skus.json          ONLY sellable SKUs -> price in cents (server refuses anything else)
  source/product-sheet-with-status.xlsx   the client's sheet with Status / Photo / Evidence columns

Rule: a design/fit/colour is sellable only if image-audit.json lists a photo for it.
Everything else stays in the data but is marked Inactive and hidden from the shop.
"""
import json
from collections import OrderedDict
from pathlib import Path

import openpyxl
from openpyxl.styles import Font, PatternFill

ROOT = Path(__file__).resolve().parent.parent
LINE_NAMES = OrderedDict([("MEN", "Mens"), ("UNI", "Unisex"), ("FEM", "Ladies"), ("KID", "Kids")])
SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL",
              "1/2", "3/4", "5/6", "7/8", "9/10", "11/12", "13/14"]


def main():
    audit = json.loads((ROOT / "source/image-audit.json").read_text(encoding="utf-8"))
    verified = {}
    for m in audit["matches"]:
        key = (m["design"], m["line"], m["colour"])
        verified[key] = m

    src = ROOT / "source/product-sheet.xlsx"
    wb = openpyxl.load_workbook(src)
    ws = wb["Full Product Sheet"]

    ref = {}
    for row in wb["Designs Reference"].iter_rows(min_row=2, values_only=True):
        if row and row[0]:
            ref[row[3]] = {"name": row[1], "subject": row[2]}

    designs = OrderedDict()
    lines = OrderedDict()
    skus = {}
    used_keys = set()

    # status columns on the client's own sheet
    hdr = [c.value for c in ws[1]]
    col_status, col_photo, col_ev = len(hdr) + 1, len(hdr) + 2, len(hdr) + 3
    ws.cell(1, col_status, "Status").font = Font(bold=True)
    ws.cell(1, col_photo, "Verified photo(s)").font = Font(bold=True)
    ws.cell(1, col_ev, "Colour evidence").font = Font(bold=True)
    green = PatternFill("solid", fgColor="D9F2D0")
    grey = PatternFill("solid", fgColor="EEEEEE")

    for r in range(2, ws.max_row + 1):
        title, desc, cat, sku, option, tags, size, gsm, price = [ws.cell(r, c).value for c in range(1, 10)]
        if not sku:
            continue
        colour_code, design_code, line_code, sku_size = sku.split("-", 3)
        if sku_size != str(size).replace("/", "-"):
            raise SystemExit(f"SKU/size mismatch on {sku}")
        colour_name = option.split(" - ")[0].strip()
        cents = int(round(float(price) * 100))
        key = (design_code, line_code, colour_code)
        m = verified.get(key)

        d = designs.setdefault(design_code, {
            "code": design_code, "name": ref[design_code]["name"], "subject": ref[design_code]["subject"],
            "active": False, "options": OrderedDict()})
        l = lines.setdefault(line_code, {"code": line_code, "name": LINE_NAMES[line_code], "gsm": gsm, "price": cents, "colours": OrderedDict()})
        l["colours"][colour_code] = colour_name

        if m:
            used_keys.add(key)
            d["active"] = True
            opt = d["options"].setdefault(f"{line_code}-{colour_code}", {
                "line": line_code, "colour": colour_code, "colourName": colour_name,
                "images": [f"img/products/fb{p:03d}.jpg" for p in m["photos"]], "sizes": []})
            opt["sizes"].append(size)
            skus[sku] = cents
            ws.cell(r, col_status, "Active").fill = green
            ws.cell(r, col_photo, ", ".join(f"#{p}" for p in m["photos"]))
            ws.cell(r, col_ev, m["colour_evidence"])
        else:
            ws.cell(r, col_status, "Inactive - no verified photo").fill = grey

    missing = set(verified) - used_keys
    if missing:
        raise SystemExit(f"Audit entries that match no SKU in the sheet: {sorted(missing)}")

    out_designs = []
    for d in designs.values():
        opts = []
        for o in d["options"].values():
            o["sizes"] = sorted(o["sizes"], key=SIZE_ORDER.index)
            opts.append(o)
        line_rank = list(LINE_NAMES)
        opts.sort(key=lambda o: (line_rank.index(o["line"]), o["colour"]))
        out_designs.append({"code": d["code"], "name": d["name"], "subject": d["subject"],
                            "active": d["active"], "options": opts})

    out_lines = [{"code": c, "name": l["name"], "gsm": l["gsm"], "price": l["price"]}
                 for c, l in ((c, lines[c]) for c in LINE_NAMES if c in lines)]

    catalog = {"designs": out_designs, "lines": out_lines}
    (ROOT / "site/assets/catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ROOT / "site/api/skus.json").write_text(json.dumps(skus, separators=(",", ":")), encoding="utf-8")

    # summary sheet
    if "Shop Status" in wb.sheetnames:
        del wb["Shop Status"]
    s = wb.create_sheet("Shop Status", 0)
    s.append(["Design", "Design code", "Shop status", "Sellable fit / colour", "Photos"])
    for c in s[1]:
        c.font = Font(bold=True)
    for d in out_designs:
        combos = "; ".join(f"{LINE_NAMES[o['line']]} {o['colourName']}" for o in d["options"])
        photos = ", ".join(sorted({p.split('fb')[1].split('.')[0].lstrip('0') for o in d["options"] for p in o["images"]}, key=int))
        row = [d["name"], d["code"], "Active" if d["active"] else "Inactive - no verified photo", combos, photos]
        s.append(row)
        s.cell(s.max_row, 3).fill = green if d["active"] else grey
    for col, w in zip("ABCDE", (24, 12, 30, 60, 20)):
        s.column_dimensions[col].width = w
    wb.save(ROOT / "source/product-sheet-with-status.xlsx")

    active = sum(1 for d in out_designs if d["active"])
    print(f"designs={len(out_designs)} active={active} inactive={len(out_designs) - active} "
          f"sellable_skus={len(skus)} of {ws.max_row - 1}")


if __name__ == "__main__":
    main()
