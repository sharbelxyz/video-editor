#!/usr/bin/env python3
"""Render the README graphics.

    ~/.video-edit-venv/bin/python docs/build_graphics.py

These are REPOSITORY PRESENTATION, not skill output. The skill itself renders
in whatever brand the user configures; this folder is the shop window and is
set in the author's own house style, the same way a project's logo is.

Rendered with Playwright rather than drawn as SVG so the real typeface is
used: GitHub will not load a webfont for an inline SVG, and a headline that
falls back to Helvetica is the one thing a brand graphic cannot do.
"""
import asyncio, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))

# Measured from the live site's stylesheet, not guessed.
CSS = """
:root{
  --ink:#050404; --surface:#181111; --surface2:#241a1a;
  --red:#C90302; --red-deep:#910404; --red-lit:#FF3D33;
  --bone:#FAFAFA; --mute:#9A8F8F; --hair:#fafafa1c; --yellow:#FFC93C;
}
*{margin:0;padding:0;box-sizing:border-box;border-radius:0 !important}
body{background:var(--ink);color:var(--bone);
     font-family:"Inter","Helvetica Neue",sans-serif;
     -webkit-font-smoothing:antialiased;overflow:hidden}
.head{font-family:"Archivo SemiExpanded","Archivo Black","Archivo",sans-serif;
      font-weight:900;font-stretch:112%;letter-spacing:-.028em;line-height:.94}
.eyebrow{font-family:"Archivo SemiExpanded","Archivo",sans-serif;font-weight:900;
         text-transform:uppercase;letter-spacing:.16em;font-size:12px;color:var(--mute)}
/* the house motifs: a 114deg hatch and a soft organic red mass */
.hatch{position:absolute;inset:0;opacity:.055;
  background:repeating-linear-gradient(114deg,var(--bone) 0 1px,transparent 1px 9px)}
.blob{position:absolute;border-radius:50% !important;filter:blur(90px);opacity:.42}
.rule{height:1px;background:var(--hair)}
.stage{position:relative;width:100%;height:100%;overflow:hidden}
"""

HERO = """
<div class="stage" style="display:flex">
  <div class="hatch"></div>
  <div class="blob" style="width:360px;height:360px;background:var(--red);
       right:120px;top:-150px;opacity:.30"></div>
  <div class="blob" style="width:300px;height:300px;background:var(--red-deep);
       right:-80px;bottom:-170px;opacity:.26"></div>

  <div style="position:relative;flex:1;padding:58px 0 58px 70px;
       display:flex;flex-direction:column;justify-content:center">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:24px">
      <div style="width:32px;height:3px;background:var(--red-lit)"></div>
      <div class="eyebrow">An agent skill &nbsp;&middot;&nbsp; MIT</div>
    </div>
    <div class="head" style="font-size:86px">VIDEO<br>EDITOR</div>
    <div style="margin-top:26px;font-size:19px;line-height:1.5;max-width:520px;opacity:.88">
      Give it a folder of footage. It cuts to the words you actually said,
      kills the dead air, writes the captions, builds the graphics in your
      brand, then <b style="color:var(--red-lit)">checks its own render</b>.
    </div>
    <div style="display:flex;gap:36px;margin-top:34px">
      <div><div class="head" style="font-size:33px;color:var(--red-lit)">94</div>
           <div class="eyebrow" style="margin-top:6px;font-size:11px">rules</div></div>
      <div><div class="head" style="font-size:33px">102</div>
           <div class="eyebrow" style="margin-top:6px;font-size:11px">tools</div></div>
      <div><div class="head" style="font-size:33px">103</div>
           <div class="eyebrow" style="margin-top:6px;font-size:11px">components</div></div>
      <div><div class="head" style="font-size:33px">12</div>
           <div class="eyebrow" style="margin-top:6px;font-size:11px">gates</div></div>
    </div>
  </div>

  <div style="position:relative;width:490px;flex:none;padding:58px 70px 58px 0;
       display:flex;flex-direction:column;justify-content:center;gap:30px">
    __TIMELINE__
  </div>
</div>"""

STEPS = [("01","FOOTAGE","camera + screen"), ("02","TRANSCRIBE","words, force-aligned"),
         ("03","CUT","to phrases, not time"), ("04","PLACE","graphics on cues"),
         ("05","RENDER","your brand"), ("06","VERIFY","read the real file"),
         ("07","MASTER","captions, chapters")]

def pipeline():
    cells = []
    for i,(n,t,s) in enumerate(STEPS):
        live = (n == "06")
        cells.append(f"""
        <div style="flex:1;position:relative;padding:26px 20px 24px;
             background:{'var(--surface2)' if live else 'var(--surface)'};
             border-top:3px solid {'var(--red)' if live else 'transparent'}">
          <div class="eyebrow" style="color:{'var(--red-lit)' if live else 'var(--mute)'};font-size:11px">{n}</div>
          <div class="head" style="font-size:19px;margin-top:13px;line-height:1.05">{t}</div>
          <div style="font-size:12.5px;color:var(--mute);margin-top:9px;line-height:1.35">{s}</div>
        </div>""")
        if i < len(STEPS)-1:
            cells.append('<div style="width:11px;flex:none;display:flex;align-items:center;'
                         'justify-content:center"><div style="width:5px;height:5px;'
                         'background:var(--red-lit)"></div></div>')
    return f"""
    <div class="stage" style="padding:46px 54px;display:flex;flex-direction:column;justify-content:center">
      <div class="hatch"></div>
      <div class="blob" style="width:300px;height:300px;background:var(--red);
           left:58%;top:-230px;opacity:.26"></div>
      <div style="position:relative">
        <div class="eyebrow" style="margin-bottom:22px">The pipeline</div>
        <div style="display:flex;align-items:stretch;min-height:118px">{''.join(cells)}</div>
        <div style="margin-top:26px;font-size:14px;color:var(--mute);line-height:1.5">
          Every graphic is cued to a <b style="color:var(--bone)">phrase the presenter says</b>,
          never to a timecode. Re-cut the video and the graphics follow, because
          they were never pinned to a clock.
        </div>
      </div>
    </div>"""

GATES = [("Black frames","a run of dead picture nobody watched to the end of"),
         ("Frozen spans","a scene rendered shorter than the slot it fills"),
         ("Duplicated audio","the same take surviving twice in one cut"),
         ("Captions off the cut","words printed that the edit removed"),
         ("Inert graphics","a composition that never changed its own pixels"),
         ("Unreached blur","redaction that passed locally and missed the render")]

def gates():
    def block(items):
        return "".join(f"""
      <div style="display:flex;align-items:flex-start;gap:13px;padding:13px 0;
           border-bottom:1px solid var(--hair)">
        <div style="width:8px;height:8px;background:var(--red);flex:none;margin-top:7px"></div>
        <div>
          <div class="head" style="font-size:16px">{t}</div>
          <div style="font-family:Inter,sans-serif;font-weight:400;font-size:13px;
               color:var(--mute);line-height:1.4;margin-top:5px;letter-spacing:0">{d}</div>
        </div>
      </div>""" for t,d in items)
    rows_a, rows_b = block(GATES[:3]), block(GATES[3:])
    return f"""
    <div class="stage" style="padding:52px 60px;display:flex;flex-direction:column;justify-content:center">
      <div class="hatch"></div>
      <div class="blob" style="width:520px;height:520px;background:var(--red-deep);
           right:-200px;bottom:-280px"></div>
      <div style="position:relative">
        <div class="eyebrow">It refuses to ship</div>
        <div class="head" style="font-size:40px;margin-top:14px;max-width:760px">
          THE GATES READ THE DELIVERED FILE,<br>
          <span style="color:var(--red-lit)">NOT THE PLAN</span>
        </div>
        <div style="margin-top:12px;font-size:15px;color:var(--mute);max-width:700px;line-height:1.5">
          A plan that is correct and a file that is correct are two different
          claims. These are measured off the render that would have shipped.
        </div>
        <div style="margin-top:22px;display:flex;gap:34px"><div style="flex:1">{rows_a}</div><div style="flex:1">{rows_b}</div></div>
      </div>
    </div>"""

BRAND = """
<div class="stage" style="padding:50px 60px;display:flex;flex-direction:column;justify-content:center">
  <div class="hatch"></div>
  <div style="position:relative">
    <div class="eyebrow">First run</div>
    <div class="head" style="font-size:38px;margin-top:14px;max-width:820px">
      IT WILL NOT EDIT A FRAME<br>UNTIL IT KNOWS <span style="color:var(--red-lit)">YOUR BRAND</span>
    </div>
    <div style="display:flex;gap:18px;margin-top:34px">
      <div style="flex:1;background:var(--surface);padding:24px;border-left:3px solid var(--red)">
        <div class="eyebrow" style="color:var(--red-lit)">Stops</div>
        <div style="font-family:ui-monospace,monospace;font-size:13px;margin-top:14px;
             color:var(--bone);line-height:1.7">
          brand/brand-guidelines.md<br>
          <span style="color:var(--red-lit)">STATUS: PLACEHOLDER</span>
        </div>
        <div style="font-size:13px;color:var(--mute);margin-top:14px;line-height:1.45">
          A render in a stranger's palette looks finished, so the mistake is
          only caught after someone has watched it.
        </div>
      </div>
      <div style="flex:1;background:var(--surface);padding:24px;border-left:3px solid var(--hair)">
        <div class="eyebrow">Asks four things</div>
        <div style="font-size:13.5px;color:var(--bone);margin-top:14px;line-height:1.85">
          1 &nbsp;Your site, so colour and type are measured<br>
          2 &nbsp;Videos you like, to calibrate pacing<br>
          3 &nbsp;Your editor, which sets the hand-off<br>
          4 &nbsp;Your formats, which set the safe areas
        </div>
      </div>
      <div style="flex:1;background:var(--surface);padding:24px;border-left:3px solid var(--hair)">
        <div class="eyebrow">Then remembers</div>
        <div style="font-family:ui-monospace,monospace;font-size:13px;margin-top:14px;
             color:var(--bone);line-height:1.7">learnings.md</div>
        <div style="font-size:13px;color:var(--mute);margin-top:14px;line-height:1.45">
          Every correction is written in as a dated rule before it is applied,
          and read back before the next cut.
        </div>
      </div>
    </div>
  </div>
</div>"""


def _bars(n, seed, lit=False):
    import random
    r = random.Random(seed); out = []
    for i in range(n):
        h = 12 + int(abs(r.gauss(0, 1)) * 22) % 30
        c = "var(--red-lit)" if lit else "rgba(250,250,250,.46)"
        out.append(f'<i style="display:block;width:2px;height:{h}px;background:{c}"></i>')
    return "".join(out)

def _track(label, time, blocks, note):
    cells = []
    for kind, w in blocks:
        if kind == "keep":
            cells.append(f'<div style="width:{w}px;height:46px;background:var(--surface2);'
                         f'display:flex;align-items:center;justify-content:center;gap:2px;'
                         f'overflow:hidden">{_bars(max(2, w // 5), w)}</div>')
        else:
            cells.append(f'<div style="width:{w}px;height:46px;background:var(--red);'
                         f'opacity:.9;display:flex;align-items:center;justify-content:center;'
                         f'gap:2px;overflow:hidden">{_bars(max(2, w // 5), w, True)}</div>')
    return f"""
    <div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
        <div class="eyebrow" style="font-size:11px">{label}</div>
        <div class="head" style="font-size:17px">{time}</div>
      </div>
      <div style="display:flex;gap:2px">{''.join(cells)}</div>
      <div style="font-size:12px;color:var(--mute);margin-top:10px">{note}</div>
    </div>"""

TIMELINE = (
    _track("Raw", "24:18",
           [("keep",64),("cut",26),("keep",48),("cut",18),("keep",72),("cut",31),("keep",56),("cut",22),("keep",13)],
           "dead air, retakes, notes to the editor")
    + '<div style="display:flex;align-items:center;gap:10px">'
      '<div style="flex:1;height:1px;background:var(--hair)"></div>'
      '<div class="eyebrow" style="font-size:10px;color:var(--red-lit)">cut to the words</div>'
      '<div style="flex:1;height:1px;background:var(--hair)"></div></div>'
    + _track("Delivered", "18:39",
             [("keep",64),("keep",48),("keep",72),("keep",56),("keep",13)],
             "every graphic still on its phrase"))

HERO = HERO.replace("__TIMELINE__", TIMELINE)

PANELS = [("hero", HERO, 1280, 470), ("pipeline", pipeline(), 1280, 330),
          ("gates", gates(), 1280, 455), ("brand", BRAND, 1280, 400)]


async def main():
    from playwright.async_api import async_playwright
    out = HERE
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        for name, body, w, h in PANELS:
            pg = await b.new_page(viewport={"width": w, "height": h},
                                  device_scale_factor=2)
            await pg.set_content(f"<style>{CSS}</style>{body}")
            await pg.wait_for_timeout(350)          # let the webfont settle
            await pg.screenshot(path=os.path.join(out, f"{name}.png"))
            await pg.close()
            print(f"  {name}.png  {w}x{h} @2x")
        await b.close()

if __name__ == "__main__":
    asyncio.run(main())
