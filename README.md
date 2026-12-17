# Infinite Sudoku · 无限数独 · Nieskończone Sudoku

A lightweight, offline Android Sudoku game (~60 KB, no permissions, Android 5.0+).

- **3 difficulties** — Easy / Medium / Hard, each with **endless levels**; clues shrink as you climb (Easy 44→38, Medium 35→30, Hard 29→24).
- Every puzzle is generated on-device and has a **unique solution**.
- **Rank system** — Easy +1, Medium +2, Hard +3 points; ranks go from Rookie to Legend, then Legend Lv.1, Lv.2… forever.
- ★ ratings, best times, notes (pencil marks), undo, erase, hints, mistake highlighting, auto-save.
- **Languages:** 中文 / English / Polski (switch in the menu).
- Like button ❤

## Install
Download [`apk/InfiniteSudoku-v1.1.apk`](apk/InfiniteSudoku-v1.1.apk) (click **Download raw file**), open it on your phone and allow installing from unknown sources.

## Build
No Gradle needed. On Ubuntu/Debian:
```bash
sudo apt install aapt apksigner zipalign android-sdk-platform-23 dalvik-exchange openjdk-17-jdk
./build.sh   # -> build/InfiniteSudoku.apk
```
Set `KEYSTORE` / `KEYSTORE_PASS` to sign with your own key.
