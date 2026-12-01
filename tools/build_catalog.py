"""Build the shop catalogue from the client's product sheet.

Usage:  python3 tools/build_catalog.py source/product-sheet.xlsx

Writes:
  site/assets/catalog.json  - compact catalogue the browser loads
  site/api/skus.json        - every sellable SKU -> price in cents (server-side price check)

Re-run this whenever the spreadsheet changes, then upload the site folder again.
"""
import json
import sys
from collections import OrderedDict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
LINE_NAMES = OrderedDict([("MEN", "Mens"), ("UNI", "Unisex"), ("FEM", "Ladies"), ("KID", "Kids")])
SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL",
              "1/2", "3/4", "5/6", "7/8", "9/10", "11/12", "13/14"]


def main(xlsx_path):
    wb = openpyxl.load_workbook(xlsx_path, read_only=True)
    ws = wb["Full Product Sheet"]
    header = None
    designs = OrderedDict()
    lines = OrderedDict()
    skus = {}

    ref = {}
    for row in wb["Designs Reference"].iter_rows(min_row=2, values_only=True):
        if row and row[0]:
            ref[row[3]] = {"name": row[1], "subject": row[2]}

    for row in ws.iter_rows(values_only=True):
        if header is None:
            header = row
            continue
        if not row or not row[3]:
            continue
        title, _desc, _cat, sku, option, _tags, size, gsm, price = row[:9]
        colour_code, design_code, line_code, sku_size = sku.split("-", 3)
        if sku_size != str(size).replace("/", "-"):  # kids SKUs write 1/2 as 1-2
            raise SystemExit(f"SKU/size mismatch on {sku}")
        colour_name = option.split(" - ")[0].strip()
        cents = int(round(float(price) * 100))

        if design_code not in designs:
            info = ref.get(design_code, {"name": option.split(" - ", 1)[1], "subject": ""})
            designs[design_code] = {"code": design_code, "name": info["name"], "subject": info["subject"]}

        line = lines.setdefault(line_code, {
            "code": line_code, "name": LINE_NAMES.get(line_code, line_code),
            "gsm": gsm, "price": cents, "colours": OrderedDict(), "sizes": set()})
        if line["price"] != cents:
            raise SystemExit(f"Mixed prices inside line {line_code}: {sku}")
        line["colours"].setdefault(colour_code, {"name": colour_name, "sizes": set()})["sizes"].add(size)
        line["sizes"].add(size)
        skus[sku] = cents

    out_lines = []
    for code in LINE_NAMES:
        if code not in lines:
            continue
        l = lines[code]
        out_lines.append({
            "code": code, "name": l["name"], "gsm": l["gsm"], "price": l["price"],
            "colours": [{"code": c, "name": v["name"], "sizes": sorted(v["sizes"], key=SIZE_ORDER.index)}
                        for c, v in l["colours"].items()],
            "sizes": sorted(l["sizes"], key=SIZE_ORDER.index),
        })

    catalog = {"designs": list(designs.values()), "lines": out_lines}
    (ROOT / "site/assets/catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ROOT / "site/api/skus.json").write_text(json.dumps(skus, separators=(",", ":")), encoding="utf-8")
    print(f"designs={len(designs)} lines={len(out_lines)} skus={len(skus)}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ROOT / "source/product-sheet.xlsx")
