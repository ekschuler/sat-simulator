import json, sys
# Each slide: screenshot, headline, subline, pop-out crop (x, y, w, h in the 923x2000 screenshot) + scale + where it sits
slides = [
 dict(id="6-test", img="test.webp", h="Practice like it's test day",
      s="Timed, adaptive modules, just like the digital SAT",
      crop=(0,140,923,252), scale=1.12, top="inplace", anchor="top"),
 dict(id="2-calc", img="calc.webp", h="Graphing calculator built in",
      s="Graph it right next to the question",
      crop=(0,318,923,282), scale=1.16, top="inplace"),
 dict(id="1-explain", img="explain.webp", h="Every answer explained",
      s="Step-by-step solutions for all 750+ questions",
      crop=(85,912,753,845), scale=1.12, top=1560),
 dict(id="3-nav", img="nav.webp", h="Practice by topic and level",
      s="Go straight to what you need to work on",
      crop=(5,720,918,370), scale=1.14, top=1560),
 dict(id="4-progress", img="progress.webp", h="See exactly where you stand",
      s="Track your accuracy in every skill",
      crop=(50,1300,825,668), scale=1.07, top="inplace"),
 dict(id="5-summary", img="summary.webp", h="Learn from every session",
      s="See your score and review your mistakes",
      crop=(38,325,848,150), scale=1.18, top="inplace"),
]
W, H = 1320, 2868
SW = 980                     # screen width inside the phone frame
k = SW / 923                 # screenshot scale
SH = round(2000 * k)
BEZ = 26
PX = (W - SW) // 2 - BEZ     # frame left
PY = 640                     # frame top
status_h = round(138 * k)
tpl = open(sys.argv[1]).read() if len(sys.argv) > 1 else None
for sl in slides:
    x, y, w, h = sl["crop"]; s = sl["scale"] * k
    pw, ph = round(w * s), round(h * s)
    if sl["top"] == "inplace":
        ox, oy = PX + BEZ + x * k, PY + BEZ + y * k
        grow = 0 if sl.get("anchor") == "top" else (ph - h * k) / 2   # "top": grow downward only
        sl = dict(sl, top=round(oy - grow), left=round(ox - (pw - w * k) / 2))
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Fraunces;font-weight:700;src:url(fonts/fraunces-latin-700-normal.woff2)}}
@font-face{{font-family:Inter;font-weight:500;src:url(fonts/inter-latin-500-normal.woff2)}}
@font-face{{font-family:Inter;font-weight:600;src:url(fonts/inter-latin-600-normal.woff2)}}
html,body{{margin:0;width:{W}px;height:{H}px;overflow:hidden}}
body{{position:relative;background:radial-gradient(ellipse at 50% 18%, #2a4cc4 0%, #1a389f 45%, #122a7d 100%);font-family:Inter}}
.rays{{position:absolute;left:50%;top:-560px;width:2200px;height:2200px;transform:translateX(-50%);
  background:repeating-conic-gradient(from 0deg, rgba(243,200,75,.10) 0deg 2.2deg, transparent 2.2deg 15deg);
  -webkit-mask:radial-gradient(circle, transparent 0 18%, #000 30%, transparent 62%);mask:radial-gradient(circle, transparent 0 18%, #000 30%, transparent 62%)}}
h1{{position:absolute;top:150px;left:90px;right:90px;margin:0;text-align:center;font:700 112px/1.06 Fraunces;color:#f3ead8;letter-spacing:-1px}}
p{{position:absolute;top:470px;left:110px;right:110px;margin:0;text-align:center;font:500 46px/1.3 Inter;color:rgba(243,234,216,.85)}}
.gold{{display:block;width:120px;height:8px;border-radius:4px;background:#f3c84b;margin:0 auto 34px}}
.phone{{position:absolute;left:{PX}px;top:{PY}px;width:{SW}px;height:{SH}px;border:{BEZ}px solid #0b1640;border-radius:150px;overflow:hidden;
  box-shadow:0 40px 90px rgba(0,0,0,.45), inset 0 0 0 2px #26357a;background:#fff}}
.screen{{position:absolute;inset:0;background:url(src/{sl['img']}) 0 0/{SW}px {SH}px no-repeat}}
.status{{position:absolute;left:0;right:0;top:0;height:{status_h}px;background:#1a39a0;color:#fff}}
.status .t{{position:absolute;left:118px;top:52px;font:600 46px Inter;letter-spacing:.5px}}
.status svg{{position:absolute;top:58px}}
.island{{position:absolute;left:50%;top:30px;width:300px;height:88px;margin-left:-150px;background:#000;border-radius:44px}}
.pop{{position:absolute;left:{sl.get('left', (W-pw)//2)}px;top:{sl['top']}px;width:{pw}px;height:{ph}px;border-radius:40px;
  background:url(src/{sl['img']}) {-round(x*s)}px {-round(y*s)}px/{round(923*s)}px auto no-repeat;
  box-shadow:0 30px 80px rgba(8,18,60,.55), 0 0 0 6px #f3c84b}}
</style></head><body><div class="rays"></div>
<h1><span class="gold"></span>{sl['h']}</h1><p>{sl['s']}</p>
<div class="phone"><div class="screen"></div><div class="status"><span class="t">9:41</span>
<div class="island"></div>
<svg style="left:{SW-292}px" width="62" height="40" viewBox="0 0 62 40"><rect x="0" y="26" width="10" height="14" rx="3" fill="#fff"/><rect x="17" y="18" width="10" height="22" rx="3" fill="#fff"/><rect x="34" y="9" width="10" height="31" rx="3" fill="#fff"/><rect x="51" y="0" width="10" height="40" rx="3" fill="#fff"/></svg>
<svg style="left:{SW-212}px" width="56" height="40" viewBox="0 0 56 40"><path d="M28 38l8-9a12 12 0 0 0-16 0z" fill="#fff"/><path d="M28 18a22 22 0 0 1 15 6l5-5a29 29 0 0 0-40 0l5 5a22 22 0 0 1 15-6z" fill="#fff"/><path d="M28 2a40 40 0 0 1 27 11l-5 5a33 33 0 0 0-44 0l-5-5A40 40 0 0 1 28 2z" fill="#fff"/></svg>
<svg style="left:{SW-140}px" width="92" height="42" viewBox="0 0 92 42"><rect x="2" y="2" width="78" height="38" rx="11" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/><rect x="8" y="8" width="66" height="26" rx="6" fill="#fff"/><rect x="84" y="14" width="6" height="14" rx="3" fill="#fff" fill-opacity=".5"/></svg>
</div></div>
<div class="pop"></div>
</body></html>"""
    open(f"{sl['id']}.html", "w").write(html)
print(json.dumps([s["id"] for s in slides]))
