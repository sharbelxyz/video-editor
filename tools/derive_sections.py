#!/usr/bin/env python3
"""
Work out the section list from the material instead of being told it.

Two independent sources, which is the point - either alone is guessable, both
agreeing is evidence:

1. THE SPOKEN SLATES. The presenter announces each section aloud while filming
   ("section three, memory"). Those announcements are cut from the finished
   video, but they are exactly what marks a boundary, and they are already
   identified during the edit as kills tagged "spoken slate".
2. THE SCRIPT. The Notion page carries the intended sections in order.

Where both agree, the section is certain. Where they disagree, the tool says so
rather than silently preferring one - a section the presenter renamed while
filming is a real editorial decision, not noise.

    python3 derive_sections.py            # print the derived list
    python3 derive_sections.py --write    # write sections.json

Output feeds the section cards and the roadmap waypoint labels.
"""
import json, os, re, sys

ROOT = os.environ.get("EDIT_ROOT") or sys.exit(
    "EDIT_ROOT not set. Refusing to guess: a silent default here operates on\n"
    "the WRONG PROJECT, and ~/video-edit/current has never existed.")
WORK = f"{ROOT}/work"

# How a slate sounds. Deliberately loose on the lead-in and tight on the shape:
# the presenter is talking to the editor, not the audience, so it is short,
# declarative, and sits alone between pauses.
# The real marker is the instruction to the editor - "and here let's put X"  - 
# not the word "section". Anything before it is lead-in; the title follows.
# Every phrasing observed across two shoots. The presenter does not use one
# formula - a single video used SIX ("here let's put X", "here the section is
# titled X", "this section is called X", "okay here let's call this section X",
# "okay and this section let's call it X", "and here this section is X") - and
# the ones that failed to match fell through to the raw slate text, so the card
# would have read "okay and this section let's call it where hermes fits".
# Anything before the marker is lead-in and is discarded; the title follows.
# Order matters: the longer, more specific forms must come first, because
# Python alternation is leftmost-first and a bare "section is" would otherwise
# swallow "section is titled".
MARKER = re.compile(
    r"(?:"
    r"let'?s\s+(?:put|do|add|call|make|name|title)"
    r"(?:\s+it)?(?:\s+this\s+(?:one|section))?"
    r"|(?:this|the)\s+(?:section|part|chapter)\s+(?:is|will\s+be)\s+"
    r"(?:titled|called|named)"
    r"|(?:this|the)\s+(?:section|part|chapter)\s+is"
    r")\s+", re.I)
# fallback for a slate phrased as a plain announcement
SLATE_ALT = re.compile(
    r"^(?:and\s+)?(?:ok(?:ay)?[,.]?\s*)?(?:here|now|next)?[\s,:-]*"
    r"(?:section|chapter|part)\b[\s,:-]*"
    r"(?:number\s+)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|"
    r"eleven|twelve|thirteen|fourteen|fifteen)?[\s,:.-]*(?P<title>.+)$", re.I)


def _undouble(t):
    """The title is usually said twice ("models and cost models and cost").
    Keep one. Longest repeated prefix wins so short titles are not mangled."""
    w = t.split()
    for n in range(len(w) // 2, 0, -1):
        if [x.lower() for x in w[:n]] == [x.lower() for x in w[n:2 * n]]:
            return " ".join(w[:n])
    return t


def spoken_slates():
    """Slates already identified by the edit, which is the strongest signal."""
    out = []
    p = f"{ROOT}/kills_spec.json"
    if not os.path.exists(p):
        return out
    for k in json.load(open(p)):
        why = (k.get("why") or k.get("reason") or "") if isinstance(k, dict) else ""
        text = (k.get("kill") or k.get("phrase") or "") if isinstance(k, dict) else ""
        if isinstance(k, list) and len(k) >= 4:
            text, why = str(k[2]), str(k[3])
        if "slate" in why.lower() and text.strip():
            out.append(text.strip())
    return out


def from_script():
    """Section headings as written, from the brief the Notion reader produced."""
    for name in ("brief.json", "edit_brief.json"):
        p = f"{ROOT}/{name}"
        if os.path.exists(p):
            d = json.load(open(p))
            secs = d.get("sections") or d.get("script_sections") or []
            out = []
            for s in secs:
                t = s.get("title") if isinstance(s, dict) else str(s)
                if t:
                    out.append(t.strip())
            if out:
                return out
    return []


def title_from_slate(text):
    text = re.sub(r"\s+", " ", text.strip())
    # LAST marker, not the first: a restarted slate ("let's do profiles, let's
    # put profiles") leaves the clean title after the final one. finditer alone
    # will not do this - the title group is greedy to end-of-string, so the
    # first match swallows the rest and there is never a second one. Find the
    # marker POSITIONS separately, then take the text after the last.
    marks = [m.end() for m in MARKER.finditer(text)]
    if marks:
        t = text[marks[-1]:].strip(" .,:-")
    else:
        m = SLATE_ALT.match(text)
        t = (m.group("title") if m else text).strip(" .,:-")
    return _undouble(t).strip(" .,:-")


def _terms():
    """Known transcription fixes, so a mishearing is not read as a rename."""
    p = f"{ROOT}/terms.json"
    if not os.path.exists(p):
        return {}
    try:
        return {k.lower(): v.lower() for k, v in json.load(open(p)).items()}
    except Exception:
        return {}


TERMS = _terms()


def norm(s):
    s = s.lower()
    # Apply terms.json BEFORE comparing. Whisper wrote "building the first
    # clock code loop" for "Claude Code", which compared unequal to the script
    # and was reported as an editorial rename - so the card would have carried
    # the mishearing. A difference the term map explains is not a disagreement.
    for wrong, right in sorted(TERMS.items(), key=lambda kv: -len(kv[0])):
        s = s.replace(wrong, right)
    return re.sub(r"[^a-z0-9 ]", "", s).strip()


def main():
    slates = [title_from_slate(s) for s in spoken_slates()]
    script = from_script()

    print(f"spoken slates: {len(slates)}   script sections: {len(script)}\n")
    if slates and script and len(slates) != len(script):
        print(f"  NOTE: counts differ. A section with no spoken slate is normal\n"
              f"        (the first one often has none) - check the pairing below.\n")
    if not slates and not script:
        raise SystemExit(
            "neither source available.\n"
            "  slates come from kills_spec.json entries tagged 'spoken slate'\n"
            "  script sections come from the Notion brief (read_page.py)")

    n = max(len(slates), len(script))
    final, notes = [], []
    for i in range(n):
        a = slates[i] if i < len(slates) else None
        b = script[i] if i < len(script) else None
        if a and b and norm(a) == norm(b):
            final.append(b); mark = "both"
        elif a and b:
            # spoken wins: what was said on the day is what the cut contains
            final.append(a); mark = "DIFFER"
            notes.append(f"  {i+1}: spoken {a!r} vs script {b!r}")
        else:
            final.append(a or b); mark = "spoken" if a else "script"
        print(f"  {i+1:2}. {final[-1][:52]:<52} [{mark}]")

    if notes:
        print("\ndisagreements (spoken kept, script shown for review):")
        print("\n".join(notes))

    if "--write" in sys.argv:
        json.dump(final, open(f"{ROOT}/sections.json", "w"), indent=1)
        print(f"\n-> sections.json ({len(final)})")


if __name__ == "__main__":
    main()
