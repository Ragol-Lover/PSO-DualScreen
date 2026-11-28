#!/usr/bin/env python3
"""Build the GPOJ8P rev 05 companion patch from its PowerPC assembly."""

import argparse
import hashlib
import shutil
import struct
from pathlib import Path

from keystone import KS_ARCH_PPC, KS_MODE_BIG_ENDIAN, KS_MODE_PPC32, Ks


SOURCE = Path(__file__).with_name("palette-jp05.s")
EXPECTED_DOL_SHA1 = "e3fba7ff26adf4708a9285ffd8d04bc4a503999b"
DISC_ID = b"GPOJ8P\x00\x05"
CODE_ADDRESS = 0x805F4000
DATA_ADDRESS = 0x805F5000
DATA_SIZE = 0xF20
HOOKS = (
    (0x801A3734, 0x80229C50, CODE_ADDRESS),
    (0x8036F8F0, 0x803709A8, CODE_ADDRESS + 4),
    (0x8036F92C, 0x803709A8, CODE_ADDRESS + 4),
)


def align(value, multiple):
    return (value + multiple - 1) & -multiple


def read_word(data, offset):
    return struct.unpack_from(">I", data, offset)[0]


def linked_branch(address, target):
    return 0x48000001 | ((target - address) & 0x03FFFFFC)


def text_offset(sections, address):
    return next(off + address - addr for off, addr, size in sections[:7] if addr <= address < addr + size)


def build(dol):
    if hashlib.sha1(dol).hexdigest() != EXPECTED_DOL_SHA1:
        raise ValueError("PsoV3.dol does not match the supported patched Japanese Rev 05 executable")

    sections = list(zip(*(struct.unpack_from(">18I", dol, base) for base in (0, 0x48, 0x90))))
    for _, addr, size in sections:
        if size and addr < DATA_ADDRESS + DATA_SIZE and addr + size > CODE_ADDRESS:
            raise ValueError("the new sections overlap a DOL section")
    bss_addr, bss_size = struct.unpack_from(">II", dol, 0xD8)
    if bss_addr < DATA_ADDRESS + DATA_SIZE and bss_addr + bss_size > CODE_ADDRESS:
        raise ValueError("the new sections overlap the DOL BSS")
    source = "\n".join(line.partition("#")[0] for line in SOURCE.read_text(encoding="utf-8").splitlines())
    assembler = Ks(KS_ARCH_PPC, KS_MODE_PPC32 | KS_MODE_BIG_ENDIAN)
    code, _ = assembler.asm(source, CODE_ADDRESS, as_bytes=True)
    if not code or len(code) > DATA_ADDRESS - CODE_ADDRESS:
        raise ValueError("the assembled patch does not fit in the reserved section")

    patched = bytearray(dol)
    for slot, address, content in ((2, CODE_ADDRESS, code), (15, DATA_ADDRESS, bytes(DATA_SIZE))):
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
    records = [(base + slot * 4, 4) for base in (0, 0x48, 0x90) for slot in (2, 15)]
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


def disc_entry(source):
    header = source.read(0x440)
    if header[:8] != DISC_ID or read_word(header, 0x1C) != 0xC2339F3D:
        raise ValueError("expected an uncompressed GameCube GPOJ8P Rev 05 ISO")
    fst_offset, fst_size = struct.unpack_from(">II", header, 0x424)
    source.seek(fst_offset)
    fst = source.read(fst_size)
    count = read_word(fst, 8)
    strings = fst[count * 12:]
    files = []
    for i in range(1, count):
        name_word, offset, size = struct.unpack_from(">III", fst, i * 12)
        if name_word >> 24:
            continue
        name_offset = name_word & 0xFFFFFF
        name = strings[name_offset:strings.index(0, name_offset)]
        files.append((offset, size, name, i))
    matches = [entry for entry in files if entry[2] == b"PsoV3.dol"]
    if len(matches) != 1:
        raise ValueError("could not find a unique PsoV3.dol in the disc FST")
    offset, size, _, index = matches[0]
    next_file = min((start for start, _, _, _ in files if start > offset), default=None)
    if next_file is None:
        source.seek(0, 2)
        next_file = source.tell()
    return offset, size, next_file - offset, fst_offset + index * 12 + 8


def patch_disc(input_path, output_path):
    if output_path.exists() or input_path.resolve() == output_path.resolve():
        raise ValueError("choose a new ISO output path")
    staging = output_path.with_name(output_path.name + ".part")
    with input_path.open("rb") as source:
        offset, size, capacity, fst_size_offset = disc_entry(source)
        source.seek(offset)
        patched = build(source.read(size))
        if len(patched) > capacity:
            raise ValueError("PsoV3.dol cannot expand into the next disc file")
        source.seek(offset + size)
        if any(source.read(len(patched) - size)):
            raise ValueError("disc padding is not empty")
        source.seek(0)
        try:
            dest = staging.open("xb")
        except FileExistsError as error:
            raise ValueError(f"staging file already exists: {staging}") from error
        try:
            with dest:
                shutil.copyfileobj(source, dest, 8 * 1024 * 1024)
                dest.seek(offset)
                dest.write(patched)
                dest.seek(fst_size_offset)
                dest.write(struct.pack(">I", len(patched)))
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
                offset, size, _, _ = disc_entry(source)
                source.seek(offset)
                checksum = hashlib.sha1(source.read(size)).hexdigest()
            print(f"PsoV3.dol SHA-1 {checksum}")
            if checksum != EXPECTED_DOL_SHA1:
                raise ValueError("this ISO does not contain the supported input PsoV3.dol")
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
