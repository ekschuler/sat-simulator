# App Store screenshots (iPhone 6.9", 1320 × 2868)

Upload these five, in order, in App Store Connect → 1.0 Prepare for Submission → iPhone 6.9" Display:

1. `1-test.png`: Practice like it's test day
2. `2-calc.png`: Graphing calculator built in
3. `3-explain.png`: Every answer explained
4. `4-nav.png`: Practice by topic and level
5. `5-summary.png`: Learn from every session

Made from the owner's phone screenshots (in `source/`): blue background, Fraunces headline,
phone frame with a clean 9:41 status bar (which also removes "◀ TestFlight"), and one enlarged detail.
`source/make.py` writes one HTML page per image; each page was rendered at 1320 × 2868 with the
fonts from `/fonts` and screenshotted. Screens with low scores (Home 21%, Skill Breakdown, Practice
Progress) were deliberately left out, because store screenshots work like an ad.
