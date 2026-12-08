#!/usr/bin/env python3
"""Render the memory-provider marks onto their own grounds, at 4K-usable size.

The favicons ship the GLYPH on transparency, and a dark glyph on transparency
disappears against this film's near-black ground. The marks the presenter sent are each on
their brand's own field -- Letta on light grey, Supermemory on dark navy -- so
they are rebuilt here from the official path geometry (taken verbatim from each
site's own SVG, so the shapes are theirs and not a redraw) with that field
behind them.

Output matches what normalise_marks.py produces for Claude Code and Hermes: a
fully opaque square whose box IS the mark, so every one of them renders the same
size in the same component.
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

ROOT = os.environ["EDIT_ROOT"]
OUT = f"{ROOT}/remotion/public/logos"
SIZE = 1024

LETTA = """
<svg viewBox="0 0 224 224" xmlns="http://www.w3.org/2000/svg">
  <path d="M130.929 92.9545H92.9546V130.929H130.929V92.9545Z" fill="#202020"/>
  <path d="M168.904 42.8702V17H54.9746V42.8702C54.9746 49.5579 49.558 54.9746 42.8702 54.9746H17V168.904H42.8702C49.558 168.904 54.9746 174.32 54.9746 181.008V206.878H168.904V181.008C168.904 174.32 174.32 168.904 181.008 168.904H206.878V54.9746H181.008C174.32 54.9746 168.904 49.5579 168.904 42.8702ZM168.904 156.794C168.904 163.482 163.487 168.898 156.799 168.898H67.0842C60.3965 168.898 54.9799 163.482 54.9799 156.794V67.079C54.9799 60.3912 60.3965 54.9746 67.0842 54.9746H156.799C163.487 54.9746 168.904 60.3912 168.904 67.079V156.794Z" fill="#202020"/>
</svg>"""

SUPER = """
<svg viewBox="-1 0 31 24" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#E4EEFB"/>
      <stop offset="52%" stop-color="#9CC4FA"/>
      <stop offset="100%" stop-color="#4E90F7"/>
    </linearGradient>
  </defs>
  <path d="M29.3388 9.46767H18.448V0.00146484H14.9293V10.2725C14.9293 11.3634 15.36 12.411 16.1254 13.183L25.018 22.151L27.506 19.6419L20.938 13.0183H29.3408V9.46975L29.3388 9.46767Z" fill="url(#g)"/>
  <path d="M1.82839 4.36056L8.39633 10.9842H-0.00646973V14.5328H10.8843V23.999H14.403V13.728C14.403 12.637 13.9723 11.5894 13.2069 10.8175L4.31635 1.85147L1.82839 4.36056Z" fill="url(#g)"/>
</svg>"""

MARKS = [
    # name,        field,      glyph scale (fraction of the square it occupies)
    ("letta",        "#C9CCD1", LETTA, 0.80),
    ("supermemory",  "#1B2028", SUPER, 0.66),
]


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": SIZE, "height": SIZE},
                              device_scale_factor=1)
        for name, field, svg, k in MARKS:
            html = f"""<!doctype html><meta charset=utf-8>
<style>html,body{{margin:0;padding:0;width:{SIZE}px;height:{SIZE}px}}
.f{{width:{SIZE}px;height:{SIZE}px;background:{field};
   display:flex;align-items:center;justify-content:center}}
.g{{width:{int(SIZE*k)}px;height:{int(SIZE*k)}px}} svg{{width:100%;height:100%}}</style>
<div class=f><div class=g>{svg}</div></div>"""
            await pg.set_content(html)
            await pg.screenshot(path=f"{OUT}/{name}_trim.png", omit_background=False)
            print(f"  {name:14} {field}  glyph {int(k*100)}%  -> {name}_trim.png {SIZE}x{SIZE}")
        await b.close()

asyncio.run(main())
