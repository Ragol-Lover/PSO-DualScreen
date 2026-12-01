#!/usr/bin/env python3
"""Generate the GC JP05 drop catalog from the reference workbook and two discs."""

import argparse
from hashlib import sha1
import json
import re
import struct
import subprocess
import tempfile
import unicodedata
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

from build_patch import DISC_ID, ORIGINAL_DOL_SHA1, MODIFIED_DOL_SHA1


SECTION_IDS = ("VIRIDIA", "GREENILL", "SKYLY", "BLUEFULL", "PURPLENUM",
               "PINKAL", "REDRIA", "ORAN", "YELLOWBOZE", "WHITILL")
DIFFICULTIES = ("NORMAL", "HARD", "VERYHARD", "ULTIMATE")
AREAS = (
    ("森", "洞窟", "坑道", "遺跡"),
    ("神殿", "宇宙船", "中央管理区", "プラント", "制御塔"),
)
BOXES = (
    ((0, "森1"), (0, "森2"), (1, "洞窟1"), (1, "洞窟2"), (1, "洞窟3"),
     (2, "坑道1"), (2, "坑道2"), (3, "遺跡1"), (3, "遺跡2"), (3, "遺跡3")),
    ((0, "神殿α"), (0, "神殿β"), (1, "宇宙船α"), (1, "宇宙船β"), (2, "密林北"),
     (2, "密林東"), (2, "高山"), (2, "海岸"), (3, "上層"), (3, "下層")),
)
# The workbook lists enemies by zone, including empty entries. These are GC
# enemies present in a zone but missing at least one difficulty's name in it.
ZONE_ADDITIONS = {(0, 0): (3, 4), (0, 3): (35, 39, 47), (1, 0): (51, 73),
                  (1, 3): (67,), (1, 4): (55, 56, 57, 58, 61, 72, 82, 83, 84)}


def read_disc(path, expected_dol):
    wanted = {b"psov3.dol", b"itemrt.gsl", b"itempt.gsl", b"itempmt.prs", b"textjapanese.pr2"}
    result = {}
    with path.open("rb") as disc:
        if disc.read(8) != DISC_ID:
            raise ValueError(f"{path}: expected GPOJ8P Rev 05")
        disc.seek(0x424)
        offset, size = struct.unpack(">II", disc.read(8))
        disc.seek(offset)
        fst = disc.read(size)
        count, = struct.unpack_from(">I", fst, 8)
        strings = fst[count * 12:]
        for name_word, offset, size in struct.iter_unpack(">III", fst[:count * 12]):
            if name_word >> 24:
                continue
            name = strings[name_word:strings.index(b"\0", name_word)].lower()
            if name in wanted:
                disc.seek(offset)
                result[name] = disc.read(size)
    if result.keys() != wanted or sha1(result.pop(b"psov3.dol")).hexdigest() != expected_dol:
        raise ValueError(f"{path}: missing resources or unexpected PsoV3.dol")
    return result


def read_gsl(data):
    result = {}
    for offset in range(0, len(data), 0x30):
        name, page, size = struct.unpack_from(">32sII", data, offset)
        if not name[0]:
            break
        start = page * 0x800
        if start + size > len(data):
            raise ValueError("GSL file extends beyond archive")
        result[name.split(b"\0")[0].decode("ascii").lower()] = data[start:start + size]
    return result


def word(data, offset):
    return struct.unpack_from(">I", data, offset)[0]


def root(data):
    return word(data, len(data) - 16)


def display_name(value):
    return unicodedata.normalize("NFKC", value).strip()


def name_key(value):
    return re.sub(r"[\s・.―ー－-]", "", display_name(value)).casefold()


def workbook_rows(path):
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with ZipFile(path) as archive:
        strings = ["".join(x.text or "" for x in cell.findall(".//s:t", ns))
                   for cell in ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))]
        sheet = ElementTree.fromstring(archive.read("xl/worksheets/sheet1.xml"))
        for row in sheet.findall(".//s:row", ns):
            cells = {}
            for cell in row.findall("s:c", ns):
                value = cell.findtext("s:v", None, ns)
                if value is not None:
                    cells[cell.get("r").rstrip("0123456789")] = strings[int(value)] if cell.get("t") == "s" else value
            yield cells


def read_reference(path, enemy_names):
    reference = {}
    zones = {}
    names = [{name_key(name): rt for rt, name in enumerate(table) if rt}
             for table in enemy_names]
    aliases = {"クリムゾンアサッシン": 12, "パン・アームズ": 21,
               "ゴル・ドラゴン": 76, "シル・ドラゴン": 44}
    for table in names:
        table.update((name_key(name), rt) for name, rt in aliases.items())
    area = None
    columns = {}
    for cells in workbook_rows(path):
        label = cells.get("A", "").strip()
        if " / " in label:
            difficulty, zone = label.split(" / ", 1)
            area = next(((ep, group.index(zone)) for ep, group in enumerate(AREAS) if zone in group), None)
            level = DIFFICULTIES.index(difficulty)
        elif label == "エネミー・箱":
            ids = {cell: ("GREENILL" if value == "GREENNILL" else value) for cell, value in cells.items()}
            columns = {cell: SECTION_IDS.index(value) for cell, value in ids.items() if value in SECTION_IDS}
        elif area is not None and label:
            episode, zone = area
            if label.startswith("箱"):
                source = next((88 + i for i, (box_zone, floor) in enumerate(BOXES[episode])
                               if box_zone == zone and name_key(floor) in name_key(label)), None)
            else:
                source = names[int(level == 3)].get(name_key(label))
                if source is not None:
                    zones.setdefault(area, set()).add(source)
            if source is None:
                continue
            for column, section in columns.items():
                items = [display_name(item) for item in cells.get(column, "").splitlines() if name_key(item)]
                if items:
                    reference[(episode, level, section, zone, source)] = items
    for area, types in ZONE_ADDITIONS.items():
        zones.setdefault(area, set()).update(types)
    return reference, zones


def read_names(resources, executable, directory):
    text_input, text_output = directory / "TextJapanese.pr2", directory / "text.json"
    pmt_input, pmt_output = directory / "ItemPMT.prs", directory / "itempmt.rel"
    text_input.write_bytes(resources[b"textjapanese.pr2"])
    pmt_input.write_bytes(resources[b"itempmt.prs"])
    commands = (("decode-text-archive", "--big-endian", "--has-pr3", text_input, text_output),
                ("decompress-prs", pmt_input, pmt_output))
    for command in commands:
        subprocess.run([executable, *map(str, command)], check=True, capture_output=True)
    collections = json.loads(text_output.read_text(encoding="utf-8"))["collections"]
    text = [[display_name(value.encode("latin1").decode("cp932", errors="replace")) for value in group]
            for group in (collections[0], collections[2], collections[3])]
    return pmt_output.read_bytes(), text[0], text[1:]


def item_name(pmt, names, code):
    kind, group, index = code
    weapons, armor, units, tools, mags = struct.unpack_from(">5I", pmt, root(pmt))
    if kind == 0 and group < 170:
        entry, stride = weapons + group * 8, 0x28
    elif kind == 1 and group in (1, 2, 3):
        entry, stride = (units, 0x10) if group == 3 else (armor + (group - 1) * 8, 0x1C)
    elif kind == 2:
        entry, stride, index = mags, 0x18, group
    elif kind == 3 and group < 24:
        entry, stride = tools + group * 8, 0x14
        if group == 2:
            return "テクニックディスク"
    else:
        return f"アイテム {code.hex().upper()}"
    count, offset = struct.unpack_from(">II", pmt, entry)
    if index < count:
        text_id = word(pmt, offset + index * stride)
        if text_id < len(names) and names[text_id]:
            return names[text_id]
    return f"アイテム {code.hex().upper()}"


def rate_percent(rate, drop_anything=100):
    if rate == 0:
        return 0
    value = (2 << max(0, (rate >> 3) - 4)) * ((rate & 7) + 7)
    return round(value * drop_anything / (1 << 32), 10)


def catalog(resources, pmt, names, enemies, zones, reference):
    rare = read_gsl(resources[b"itemrt.gsl"])
    common = read_gsl(resources[b"itempt.gsl"])
    index = {}
    reference_matches = 0
    for episode, area_names in enumerate(AREAS):
        for difficulty, letter in enumerate("nhvu"):
            for section in range(10):
                suffix = f'{"l" if episode else ""}{letter}{section}.rel'
                rel = rare["itemrt" + suffix]
                pt = common["itempt" + suffix]
                enemy_offset, box_count, box_areas, box_drops = struct.unpack_from(">4I", rel, root(rel))
                dar_offset = word(pt, root(pt) + 0x1C)
                rows = []
                for zone, _ in enumerate(area_names):
                    for rt in sorted(zones.get((episode, zone), ())):
                        at = enemy_offset + rt * 4
                        rate, code = rel[at], rel[at + 1:at + 4]
                        if not rate or not any(code) or not pt[dar_offset + rt]:
                            continue
                        item = item_name(pmt, names, code)
                        labels = reference.get((episode, difficulty, section, zone, rt), ())
                        sheet_name = next((name for name in labels if name_key(name) == name_key(item)), None)
                        reference_matches += sheet_name is not None
                        rows.append([zone, enemies[int(difficulty == 3)][rt], rt, sheet_name or item,
                                     rate_percent(rate, pt[dar_offset + rt])])
                remaining = [1.0] * len(BOXES[episode])
                for box in range(box_count):
                    slot = rel[box_areas + box] - 1
                    at = box_drops + box * 4
                    rate, code = rel[at], rel[at + 1:at + 4]
                    if not rate or not any(code) or not 0 <= slot < len(BOXES[episode]):
                        continue
                    zone, floor = BOXES[episode][slot]
                    item = item_name(pmt, names, code)
                    labels = reference.get((episode, difficulty, section, zone, 88 + slot), ())
                    sheet_name = next((name for name in labels if name_key(name) == name_key(item)), None)
                    reference_matches += sheet_name is not None
                    chance = rate_percent(rate)
                    rows.append([zone, f"箱（{floor}）", -1, sheet_name or item, round(chance * remaining[slot], 10)])
                    remaining[slot] *= 1 - chance / 100
                index[f"{episode}.{difficulty}.{section}"] = rows
    return index, reference_matches


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("workbook", "clean_iso", "modified_iso", "newserv", "output"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    result = {}
    with tempfile.TemporaryDirectory(prefix="pso-drop-catalog-") as temp:
        directory = Path(temp)
        for variant, path, checksum in ((1, args.clean_iso, ORIGINAL_DOL_SHA1),
                                        (2, args.modified_iso, MODIFIED_DOL_SHA1)):
            resources = read_disc(path, checksum)
            pmt, names, enemies = read_names(resources, args.newserv.resolve(), directory)
            reference, zones = read_reference(args.workbook, enemies)
            data, matches = catalog(resources, pmt, names, enemies, zones, reference if variant == 1 else {})
            print(f"{path.name}: {sum(map(len, data.values()))} rows, {matches} labels matched the workbook")
            result[variant] = data
    with args.output.open("w", encoding="utf-8", newline="\n") as output:
        output.write("window.psoDropCatalog = {\n")
        for variant, tables in result.items():
            output.write(f'  "{variant}": {{\n')
            for key, rows in tables.items():
                output.write(f'    "{key}": [\n')
                for row in rows:
                    output.write("      " + json.dumps(row, ensure_ascii=False) + ",\n")
                output.write("    ],\n")
            output.write("  },\n")
        output.write("};\n")


if __name__ == "__main__":
    main()
