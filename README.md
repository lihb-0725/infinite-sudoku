# Infinite Sudoku · 无限数独 · Nieskończone Sudoku

A lightweight, offline Android Sudoku game (~60 KB, no permissions, Android 5.0+).

- **3 difficulties** — Easy / Medium / Hard, each with **endless levels**; clues shrink as you climb (Easy 44→38, Medium 35→30, Hard 29→24).
- Every puzzle is generated on-device and has a **unique solution**. Boards are random: every player, and every replay, gets a different puzzle; difficulty still rises with the level.
- **Rank system** — Easy +1, Medium +2, Hard +3 points; ranks go from Rookie to Legend, then Legend Lv.1, Lv.2… forever.
- ★ ratings, best times, notes (pencil marks), undo, erase, hints, mistake highlighting, auto-save.
- **29 languages** (switch with 🌐 in the menu; defaults to your phone's language): 简体中文, 繁體中文, English, Español, Français, Deutsch, Italiano, Português, Polski, Русский, Українська, Türkçe, 日本語, 한국어, Tiếng Việt, Bahasa Indonesia, Nederlands, Svenska, Dansk, Norsk, Suomi, Čeština, Magyar, Română, Ελληνικά, العربية, हिन्दी, ไทย, Bahasa Melayu.
  Translations live in `tools/translations.py`; run `python3 tools/gen_i18n.py` after editing.
- Like button ❤

## Web version (iPhone, iPad, Android, computers)
Same game in the browser, nothing to install. Source is in `web/` (plain HTML/CSS/JS, no build step) and `server/` (Cloudflare Worker + D1 database).

- Adapts to phones, tablets, landscape and desktop; keyboard: arrows, 1-9, N notes, H hint, U undo, Esc menu.
- Plays offline after the first visit. Progress is kept on the device and synced when back online.
- Optional account: nickname + 6-digit PIN, no email. A forgotten PIN cannot be recovered.
- Leaderboards per difficulty, by puzzles solved and by fastest time. Puzzles solved with hints don't count.

```bash
npm ci
echo 'PIN_SECRET=local-dev-only' > .dev.vars
npm run dev     # http://localhost:8787
npm test
```
To deploy: create a D1 database named `infinite-sudoku`, put its id in `wrangler.jsonc`, run `npx wrangler secret put PIN_SECRET` with a long random value, then `npm run deploy`. Never change `PIN_SECRET` afterwards: every PIN would stop working.
Web-only texts are in `tools/translations_web.py`.

## Install (Android app)
Download [`apk/InfiniteSudoku-v1.2.apk`](apk/InfiniteSudoku-v1.2.apk) (click **Download raw file**), open it on your phone and allow installing from unknown sources.

## Build (Android app)
No Gradle needed. On Ubuntu/Debian:
```bash
sudo apt install aapt apksigner zipalign android-sdk-platform-23 dalvik-exchange openjdk-17-jdk
./build.sh   # -> build/InfiniteSudoku.apk
```
Set `KEYSTORE` / `KEYSTORE_PASS` to sign with your own key.
