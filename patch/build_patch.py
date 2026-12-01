#!/usr/bin/env python3
"""Build the GPOJ8P rev 05 companion patch from its PowerPC assembly."""

import argparse
import hashlib
import shutil
import struct
from pathlib import Path

from keystone import KS_ARCH_PPC, KS_MODE_BIG_ENDIAN, KS_MODE_PPC32, Ks


SOURCE = Path(__file__).with_name("palette-jp05.s")
DISC_ID = b"GPOJ8P\x00\x05"
ORIGINAL_ISO_SHA1 = "33616332f2be3ef1538fe488f6bcdbd3c368d041"
ORIGINAL_DOL_SHA1 = "19db3fc79c31a467c044e8ed6f5681727dbb783b"
MODIFIED_DOL_SHA1 = "e3fba7ff26adf4708a9285ffd8d04bc4a503999b"
SUPPORTED_DOLS = {
    ORIGINAL_DOL_SHA1: "original GPOJ8P Rev 05",
    MODIFIED_DOL_SHA1: "supported previously modified GPOJ8P Rev 05",
}
PATCHED_DOL_SHA1S = {
    "9b82f2b8d084325c37a8148746af69ae7195a7dc",
    "d6cb0b589cb26ceccb8a2839349c5b9f102bd711",
    "a71979c5fd489bfad9f3978e856063120d36cb01",
    "28d09ccf556806100b3ef4585e792a2fe4fc2622",
    "3b5577c2fecb1ac009eeb49d85623e2508520aa9",
    "a78c41ea906575579bb989f08244d7714a325161",
}
BOOT_DOL_MD5 = "ef763f4d6bd496e803d11b357a7b74e0"
ORIGINAL_RELOCATION_OFFSET = 0x0A102800
CODE_ADDRESS = 0x805F4000
DATA_ADDRESS = 0x805F5000
DATA_SIZE = 0xF20
UTILITY_ADDRESS = 0x805F7000
UTILITY_SIZE = 0x600
ARENA_FLOOR = 0x805F8000
DOL_PATCH_SLOTS = (2, 15, 16)
HOOKS = (
    (0x801A3734, 0x80229C50, CODE_ADDRESS),
    (0x8013B140, 0x8013C914, CODE_ADDRESS + 4),
    (0x8036F8F0, 0x803709A8, CODE_ADDRESS + 8),
    (0x8036F92C, 0x803709A8, CODE_ADDRESS + 8),
    (0x8011ABF8, 0x8011C38C, CODE_ADDRESS + 12),
)


def align(value, multiple):
    return (value + multiple - 1) & -multiple


def read_word(data, offset):
    return struct.unpack_from(">I", data, offset)[0]


def linked_branch(address, target):
    return 0x48000001 | ((target - address) & 0x03FFFFFC)


def text_offset(sections, address):
    return next(off + address - addr for off, addr, size in sections[:7] if addr <= address < addr + size)


def identify_dol(dol):
    checksum = hashlib.sha1(dol).hexdigest()
    if checksum in PATCHED_DOL_SHA1S:
        raise ValueError(f"PsoV3.dol already contains the palette patch; use the original input ISO (SHA-1 {checksum})")
    if checksum not in SUPPORTED_DOLS:
        raise ValueError(f"unsupported PsoV3.dol SHA-1 {checksum}")
    return checksum


def build(dol):
    checksum = identify_dol(dol)

    sections = list(zip(*(struct.unpack_from(">18I", dol, base) for base in (0, 0x48, 0x90))))
    for _, addr, size in sections:
        if size and addr < ARENA_FLOOR and addr + size > CODE_ADDRESS:
            raise ValueError("the new sections overlap a DOL section")
    bss_addr, bss_size = struct.unpack_from(">II", dol, 0xD8)
    if bss_addr < ARENA_FLOOR and bss_addr + bss_size > CODE_ADDRESS:
        raise ValueError("the new sections overlap the DOL BSS")
    source = "\n".join(line.partition("#")[0] for line in SOURCE.read_text(encoding="utf-8").splitlines())
    assembler = Ks(KS_ARCH_PPC, KS_MODE_PPC32 | KS_MODE_BIG_ENDIAN)
    code, _ = assembler.asm(source, CODE_ADDRESS, as_bytes=True)
    if not code or len(code) > DATA_ADDRESS - CODE_ADDRESS:
        raise ValueError("the assembled patch does not fit in the reserved section")

    patched = bytearray(dol)
    utility = bytearray(UTILITY_SIZE)
    struct.pack_into(">I", utility, 0x3A4, 1 if checksum == ORIGINAL_DOL_SHA1 else 2)
    payloads = ((CODE_ADDRESS, code), (DATA_ADDRESS, bytes(DATA_SIZE)), (UTILITY_ADDRESS, utility))
    for slot, (address, content) in zip(DOL_PATCH_SLOTS, payloads):
        if any(sections[slot]):
            raise ValueError(f"DOL section {slot} is occupied")
        aligned_offset = align(len(patched), 32)
        patched.extend(bytes(aligned_offset - len(patched)))
        for base, value in ((0, aligned_offset), (0x48, address), (0x90, len(content))):
            struct.pack_into(">I", patched, base + slot * 4, value)
        patched.extend(content)

    for address, original, replacement in HOOKS:
        offset = text_offset(sections, address)
        if read_word(dol, offset) != linked_branch(address, original):
            raise ValueError(f"the call site at 0x{address:08X} has changed")
        struct.pack_into(">I", patched, offset, linked_branch(address, replacement))
    return patched


def write_ips(source, patched, out):
    sections = list(zip(*(struct.unpack_from(">18I", source, base) for base in (0, 0x48, 0x90))))
    records = [(base + slot * 4, 4) for base in (0, 0x48, 0x90) for slot in DOL_PATCH_SLOTS]
    records.extend((text_offset(sections, address), 4) for address, _, _ in HOOKS)
    records.append((len(source), len(patched) - len(source)))
    data = bytearray(b"PATCH")
    for offset, size in records:
        data.extend(offset.to_bytes(3, "big"))
        data.extend(size.to_bytes(2, "big"))
        data.extend(patched[offset:offset + size])
    data.extend(b"EOF")
    with out.open("xb") as target:
        target.write(data)


def prepare_disc(source):
    disc_size = source.seek(0, 2)
    source.seek(0)
    header = source.read(0x440)
    if len(header) != 0x440 or header[:8] != DISC_ID or read_word(header, 0x1C) != 0xC2339F3D:
        raise ValueError("expected an uncompressed GameCube GPOJ8P Rev 05 ISO")
    boot_offset, fst_offset, fst_size, fst_capacity = struct.unpack_from(">4I", header, 0x420)
    fst_end = fst_offset + max(fst_size, fst_capacity)
    if not 0x440 <= boot_offset <= fst_offset - 0x100 or fst_size < 12 or fst_end > disc_size:
        raise ValueError("invalid GameCube boot DOL or file table location")

    source.seek(fst_offset)
    fst = source.read(fst_size)
    count = read_word(fst, 8)
    if not 1 <= count <= len(fst) // 12:
        raise ValueError("invalid GameCube file table")
    strings = fst[count * 12:]
    files = []
    for i in range(1, count):
        name_word, offset, size = struct.unpack_from(">III", fst, i * 12)
        if name_word >> 24:
            continue
        name_offset = name_word & 0xFFFFFF
        name_end = strings.find(b"\x00", name_offset)
        if name_end == -1 or offset + size > disc_size:
            raise ValueError("invalid GameCube file table entry")
        files.append((offset, size, strings[name_offset:name_end], i))
    matches = [entry for entry in files if entry[2].lower() == b"psov3.dol"]
    if len(matches) != 1:
        raise ValueError("could not find a unique PsoV3.dol in the disc FST")
    offset, size, _, index = matches[0]
    source.seek(offset)
    dol = source.read(size)
    checksum = identify_dol(dol)

    if checksum == ORIGINAL_DOL_SHA1:
        source.seek(0)
        disc_checksum = hashlib.file_digest(source, "sha1").hexdigest()
        if disc_checksum != ORIGINAL_ISO_SHA1:
            raise ValueError(f"expected the original ISO SHA-1 {ORIGINAL_ISO_SHA1}, got {disc_checksum}")
        destination = ORIGINAL_RELOCATION_OFFSET
    else:
        destination = offset

    # Match the boot DOL hash reported by Dolphin-LNK to the theme.
    source.seek(boot_offset)
    boot_header = source.read(0x100)
    section_offsets = struct.unpack_from(">18I", boot_header)
    section_sizes = struct.unpack_from(">18I", boot_header, 0x90)
    boot_size = max(start + length for start, length in zip(section_offsets, section_sizes))
    if not 0x100 <= boot_size <= fst_offset - boot_offset:
        raise ValueError("invalid GameCube boot DOL size")
    source.seek(boot_offset)
    boot_checksum = hashlib.md5(source.read(boot_size), usedforsecurity=False).hexdigest()
    if boot_checksum != BOOT_DOL_MD5:
        raise ValueError(f"unsupported boot DOL MD5 {boot_checksum}")

    patched = build(dol)
    end = destination + len(patched)
    if destination < fst_end or end > disc_size or any(
        file_size and file_start < end and destination < file_start + file_size
        for file_start, file_size, _, file_index in files
        if destination != offset or file_index != index
    ):
        raise ValueError("the expanded PsoV3.dol overlaps disc data or extends past the ISO")
    if destination == offset:
        source.seek(offset + size)
        if any(source.read(len(patched) - size)):
            raise ValueError("the padding after PsoV3.dol is not empty")
    fst_entry = fst_offset + index * 12 + 4
    return checksum, patched, destination, fst_entry


def patch_disc(input_path, output_path):
    if output_path.exists() or input_path.resolve() == output_path.resolve():
        raise ValueError("choose a new ISO output path")
    staging = output_path.with_name(output_path.name + ".part")
    with input_path.open("rb") as source:
        _, patched, destination, fst_entry = prepare_disc(source)
        source.seek(0)
        try:
            dest = staging.open("xb")
        except FileExistsError as error:
            raise ValueError(f"staging file already exists: {staging}") from error
        try:
            with dest:
                shutil.copyfileobj(source, dest, 8 * 1024 * 1024)
                dest.seek(destination)
                dest.write(patched)
                dest.seek(fst_entry)
                dest.write(struct.pack(">II", destination, len(patched)))
            staging.rename(output_path)
        except BaseException:
            staging.unlink(missing_ok=True)
            raise
    return patched


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("format", choices=("check", "dol", "ips", "iso"))
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path, nargs="?")
    args = parser.parse_args()
    try:
        if args.format == "check":
            if args.output is not None:
                parser.error("check takes only an input ISO")
            with args.input.open("rb") as source:
                checksum, _, destination, _ = prepare_disc(source)
            print(f"Compatible input: {SUPPORTED_DOLS[checksum]}")
            print(f"PsoV3.dol SHA-1 {checksum}")
            print(f"Patched PsoV3.dol ISO offset 0x{destination:08X}")
            return
        if args.output is None:
            parser.error(f"{args.format} requires a new output path")
        if args.format == "iso":
            patched = patch_disc(args.input, args.output)
        else:
            source = args.input.read_bytes()
            patched = build(source)
            if args.format == "ips":
                write_ips(source, patched, args.output)
            else:
                with args.output.open("xb") as output:
                    output.write(patched)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"{args.output} | patched PsoV3.dol SHA-256 {hashlib.sha256(patched).hexdigest()}")


if __name__ == "__main__":
    main()
