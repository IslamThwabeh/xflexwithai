"""Offline deterministic visual fixtures. Run from project root with Python + Pillow on Windows."""
import json
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path("output/lexai-accuracy-2026-12-24/charts")
# Symbol, observed frame, exact last label, scenario, expected flow.
# Each H4 in the specialized flow follows the immediately preceding M15.
CASES = {
    "development": [
        ("XAUUSD.m", "M15", "3601.72", "positions", "m15"),
        ("XAUUSD.m", "H4", "3601.35", "positions", "h4"),
        ("XAUUSD", "M15", "3601.720", "near", "m15"),
        ("XAUUSD", "H4", "3601.315", "ohlc", "h4"),
        ("EURUSD", "H1", "1.08405", "positions", "single"),
        ("USDJPY", "M15", "152.300", "near", "m15"),
        ("XAUUSD", "M15", "3600.00", "cropped", "m15"),
        ("EURUSD", "H4", "1.09300", "poor", "single"),
        ("XAUUSD", "M15", "3602.53", "ticket", "single"),
        ("XAUUSD", "H1", "3601.74", "wrong_frame", "m15"),
        ("XAUUSD", "M15", "3600.80", "flat", "m15"),
        ("GBPUSD", "H4", "1.30005", "wrong_symbol", "h4"),
    ],
    "acceptance": [
        ("XAUUSD", "M15", "3642.10", "ohlc", "m15"),
        ("XAUUSD", "H4", "3642.98", "near", "h4"),
        ("XAUUSD.m", "M15", "3599.010", "positions", "m15"),
        ("XAUUSD.m", "H4", "3598.990", "positions", "h4"),
        ("GBPJPY", "M30", "192.805", "positions", "single"),
        ("USDCAD", "H4", "1.42560", "near", "single"),
        ("XAUUSD.m", "H4", "3610.100", "poor", "single"),
        ("USDJPY", "M15", "152.513", "cropped", "m15"),
        ("EURUSD", "M15", "1.09234", "ticket", "single"),
        ("GBPUSD", "M5", "1.31500", "wrong_frame", "m15"),
        ("EURUSD", "M15", "1.08100", "flat", "m15"),
        ("USDCAD", "H4", "1.42005", "wrong_symbol", "h4"),
    ],
}
ISSUE = dict(ticket="wrong_screen", cropped="image_quality", poor="image_quality",
             wrong_frame="wrong_timeframe", wrong_symbol="instrument_mismatch", flat="market_structure")


def reference(i, case):
    symbol, frame, quote, scenario, flow = case
    readable = scenario not in ("ticket", "poor", "cropped")
    return dict(file=f"{i:02}.png", flow=flow, scenario=scenario,
                symbol=symbol.removesuffix(".m") if readable else None,
                frame=frame if readable else None, quote=quote if readable else None,
                parent=f"{i-1:02}.png" if flow == "h4" else None,
                expectedReason=ISSUE.get(scenario),
                displayQuote=quote if scenario not in ISSUE or scenario == "flat" else None)


def draw_chart(case, seed, path):
    symbol, frame, quote, scenario, _ = case
    rng = random.Random(seed)
    digits = len(quote.split(".")[1])
    price = float(quote)
    span = 9 if symbol.startswith("XAU") else 1.5 if symbol.endswith("JPY") else .009
    fmt = lambda value: f"{value:.{digits}f}"
    width, height = (900, 1950) if seed % 4 else (1500, 960)
    dark = seed % 2
    bg, ink, grid = ("#111827", "#f1f5f9", "#374151") if dark else ("#fafafa", "#161e2a", "#d8dee5")
    image = Image.new("RGB", (width, height), bg)
    pen = ImageDraw.Draw(image)
    axis, mid, half = width-182, height//2, height//2-185
    def label(x, y, text, color=ink, size=26):
        pen.text((x, y), text, fill=color, font=ImageFont.truetype("arial.ttf", size), anchor="lm")
    def y_of(value):
        return round(mid - half * (value-price)/span)
    label(29, 42, "09:41                  Charts                                      5G    88%")
    label(29, 99, symbol + ("   Market execution" if scenario == "ticket" else "   "+frame), size=37)
    if scenario == "ticket":
        for i, text in enumerate(["Volume    -    0.10    +", "Stop Loss     "+fmt(price-span*.3),
                                  "Take Profit     "+fmt(price+span*.6), "SELL    "+quote+"       BUY    "+fmt(price+span*.01)]):
            label(55, 280+i*134, text, size=38)
    else:
        label(29, 149, "O "+fmt(price-span*.07)+"   H "+fmt(price+span*.14)+"   L "+fmt(price-span*.2)+"   C "+fmt(price-span*.05))
        for step in range(-9, 10, 2):
            p = price+span*step/10
            y = y_of(p)
            pen.line((18, y, axis, y), grid, 2)
            label(axis+10, y, fmt(p))
        for x in range(25, axis, 96):
            pen.line((x, mid-half, x, mid+half), grid, 2)
        count = (axis-38)//16
        data = [price]
        for _ in range(count):
            delta = 0 if scenario == "flat" else rng.uniform(-.13,.13)*span
            data.append(max(price-.75*span, min(price+.75*span, data[-1]+delta)))
        for i in range(count):
            x = axis-20-i*16
            close, start = data[i:i+2]
            color = "#13a58b" if close > start else "#e55564"
            wick = 2 if scenario == "flat" else rng.randint(4,33)
            top, bottom = sorted((y_of(close), y_of(start)))
            pen.line((x, top-wick, x, bottom+wick), color, 2)
            pen.rectangle((x-5, top, x+5, max(top+2, bottom)), color)
        if scenario in ("positions","near","ohlc"):
            entry = 3599.20 if seed in (1,2) else price-span*(.017 if scenario == "near" else .26)
            for tag, value, color in [("BUY 0.10",entry,"#3984dc"),("SL",price-span*.51,"#eb5555"),
                                      ("TP",price+span*.65,"#10967a"),("SELL LIMIT",price+span*.32,"#e29118")]:
                y = y_of(value)
                for x in range(15, width, 25):
                    pen.line((x,y,x+12,y),color,2)
                label(24,y-17,tag+"  "+fmt(value),color)
                label(axis+12,y,fmt(value),color)
        if scenario != "cropped":
            pen.line((12,mid,axis,mid),"#187dab",3)
            pen.rectangle((axis,mid-23,width,mid+23),"#187dab")
            label(axis+10,mid,quote,"white",31)
        else:
            pen.rectangle((axis,mid-half,width,mid+half),bg)
        label(25,height-130,"03 Dec       08 Dec       12 Dec       16 Dec       20 Dec")
        label(25,height-54,"Quotes         Chart         Trade         History         Settings")
    if scenario == "poor":
        image = image.resize((112,220)).resize(image.size)
    image.save(path)


for batch, (name, cases) in enumerate(CASES.items()):
    folder = ROOT/name
    folder.mkdir(parents=True, exist_ok=True)
    refs = [reference(i,c) for i,c in enumerate(cases,1)]
    (folder/"answers.json").write_text(json.dumps(refs, indent=2), encoding="utf8")
    for i, case in enumerate(cases,1):
        draw_chart(case, batch*12+i, folder/refs[i-1]["file"])
    print(name, len(refs), "readable", sum(r["quote"] is not None for r in refs))
