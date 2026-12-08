#!/usr/bin/env python3
"""Catch text that will render as literal characters instead of the glyph.

WHY THIS EXISTS. A delivered 4K master carried `41\\u00d7 faster` across the
hook in 156px red type, for about a second. The source said:

    {Math.round(BIG_MS / JEV_MS)}\\u00d7          <- JSX TEXT: renders literally
    {r.done ? "DONE" : "\\u2026"}                 <- STRING LITERAL: fine

An escape is only an escape inside a quoted string. In JSX text it is six
characters, and every gate passed: they check timing, frames, drift, safe
zones, redaction and retakes. None of them reads the WORDS inside a graphic.

Run it before a render sweep, next to check_wiring.py.

    EDIT_ROOT=... python3 verify_graphic_text.py
"""
import os, re, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit("EDIT_ROOT not set")
SRC = f"{ROOT}/remotion/src"

# an escape that is NOT inside a quoted string or a template literal
ESC = re.compile(r"\\u[0-9a-fA-F]{4}|\\n|\\t")
# strip anything quoted so only bare JSX text survives the scan
QUOTED = re.compile(r'"(?:[^"\\]|\\.)*"' r"|'(?:[^'\\]|\\.)*'" r"|`(?:[^`\\]|\\.)*`")
SKIP = re.compile(r"^\s*(//|\*|/\*)")


def main():
    bad = []
    for fn in sorted(os.listdir(SRC)):
        if not fn.endswith(".tsx") or ".bak" in fn:
            continue
        for n, line in enumerate(open(f"{SRC}/{fn}"), 1):
            if SKIP.match(line):
                continue
            bare = QUOTED.sub("", line)
            for m in ESC.finditer(bare):
                bad.append((fn, n, m.group(0), line.strip()[:76]))

    for fn, n, esc, line in bad:
        print(f"  !! {fn}:{n}  {esc} outside a string literal")
        print(f"     {line}")
    print(f"{len(bad)} literal escape(s) in JSX text")
    if bad:
        print("   In JSX text an escape is just characters. Paste the real glyph,")
        print("   or move it inside a quoted string.")
    return 1 if bad else 0


sys.exit(main())
