# App Store screenshots (iPhone 6.9", 1320 × 2868)

Upload these six, in order, in App Store Connect → 1.0 Prepare for Submission → iPhone 6.9" Display:

1. `1-explain.png`: Every answer explained (all 750+ questions)
2. `2-calc.png`: Graphing calculator built in
3. `3-nav.png`: Practice by topic and level
4. `4-progress.png`: See exactly where you stand
5. `5-summary.png`: Learn from every session
6. `6-test.png`: Practice like it's test day (last: only 2 tests, and they suit bigger screens)

Made from the owner's phone screenshots (in `source/`): blue background, Fraunces headline,
phone frame with a clean 9:41 status bar (which also removes "◀ TestFlight"), and one enlarged detail.
`source/make.py` writes one HTML page per image; each page was rendered at 1320 × 2868 with the
fonts from `/fonts` and screenshotted. Screens with very low scores (an older Home at 21%, an early Skill Breakdown) were deliberately left out; the Practice Progress shot uses a realistic 72%, because store screenshots work like an ad.

`iphone-6.5/` has the same six at 1284 × 2778, for App Store Connect's **iPhone 6.5" Display** slot,
in case the page asks for that size instead of 6.9" (each slot only accepts its own size).
`iphone-6.3/` has the same six at 1206 × 2622, for the **iPhone 6.1" / 6.3" Display** slot.
