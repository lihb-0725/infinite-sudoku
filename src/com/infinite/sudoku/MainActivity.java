package com.infinite.sudoku;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Random;
import static com.infinite.sudoku.I18n.t;
import static com.infinite.sudoku.I18n.f;

public class MainActivity extends Activity implements BoardView.Listener {

    static final String REPO_URL = "https://github.com/lihb-0725/infinite-sudoku";
    static String dname(int d) { return t("d" + d); }
    static final int[] DCOLOR = {0xFF10B981, 0xFFF59E0B, 0xFFEF4444};
    static final int BG = 0xFFF5F7FB, PRIMARY = 0xFF4F46E5, INK = 0xFF1E293B, MUTED = 0xFF64748B;
    static final int RANK_COUNT = 8;
    static final int[] RANK_PTS = {0, 10, 30, 60, 100, 160, 250, 400};

    SharedPreferences sp;
    FrameLayout root;
    LinearLayout gameView;
    BoardView board;
    TextView titleTv, infoTv, timerTv, notesBtn, statusTv;
    final TextView[] numBtns = new TextView[10];

    int diff, level, mistakes, hints;
    int[] puzzle, solution, cur, notes;
    long elapsed;
    boolean inGame, solved, notesMode, generating;
    final ArrayList<Object[]> undo = new ArrayList<Object[]>();
    final Handler handler = new Handler();
    final Runnable tick = new Runnable() {
        public void run() {
            if (inGame && !solved && !generating && puzzle != null) { elapsed++; updateInfo(); }
            handler.postDelayed(this, 1000);
        }
    };

    int dp(float v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        sp = getSharedPreferences("sudoku", MODE_PRIVATE);
        String code = sp.getString("lang_code", null);
        if (code == null && sp.contains("lang")) {            // migrate v1.1 index (0 zh, 1 en, 2 pl)
            int old = sp.getInt("lang", 1);
            code = old == 0 ? "zh" : old == 2 ? "pl" : "en";
        }
        if (code == null || I18n.indexOf(code) < 0) code = I18n.systemDefault();
        I18n.lang = I18n.indexOf(code);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);
        buildGame();
        showMenu();
    }

    @Override protected void onResume() { super.onResume(); handler.removeCallbacks(tick); handler.postDelayed(tick, 1000); }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(tick); saveGame(); }

    @Override
    public void onBackPressed() {
        if (inGame) { saveGame(); showMenu(); } else super.onBackPressed();
    }

    // ---------- UI helpers ----------
    Drawable bg(int color, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radius));
        GradientDrawable mask = new GradientDrawable();
        mask.setColor(0xFFFFFFFF);
        mask.setCornerRadius(dp(radius));
        return new RippleDrawable(ColorStateList.valueOf(0x22000000), g, mask);
    }

    TextView tv(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    LinearLayout.LayoutParams lp(int w, int h) { return new LinearLayout.LayoutParams(w, h); }

    // ---------- Menu ----------
    int points() { return sp.getInt("points", 0); }

    void showMenu() {
        inGame = false;
        root.removeAllViews();
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(20), dp(28), dp(20), dp(24));
        sv.addView(col);

        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = tv(t("app"), 30, INK, true);
        head.addView(title, new LinearLayout.LayoutParams(0, -2, 1f));
        String lc = I18n.CODES[I18n.lang];
        TextView langBtn = tv("🌐 " + ("zh".equals(lc) ? "中" : "zh-Hant".equals(lc) ? "繁" : lc.toUpperCase()), 14, PRIMARY, true);
        langBtn.setPadding(dp(12), dp(8), dp(12), dp(8));
        langBtn.setBackground(bg(0xFFE0E7FF, 20));
        langBtn.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { chooseLanguage(); } });
        head.addView(langBtn);
        col.addView(head);
        TextView sub = tv(t("subtitle"), 14, MUTED, false);
        sub.setPadding(0, dp(4), 0, dp(18));
        col.addView(sub);

        // Rank card
        int pts = points();
        int ri = 0;
        for (int i = 0; i < RANK_PTS.length; i++) if (pts >= RANK_PTS[i]) ri = i;
        String rank;
        int nextAt;
        if (ri == RANK_COUNT - 1) {
            int lv = (pts - 400) / 200 + 1;
            rank = f("legendLv", lv);
            nextAt = 400 + lv * 200;
        } else {
            rank = t("r" + ri);
            nextAt = RANK_PTS[ri + 1];
        }
        int total = sp.getInt("cleared0", 0) + sp.getInt("cleared1", 0) + sp.getInt("cleared2", 0);
        LinearLayout rc = new LinearLayout(this);
        rc.setOrientation(LinearLayout.VERTICAL);
        rc.setPadding(dp(18), dp(16), dp(18), dp(16));
        GradientDrawable rg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xFF4F46E5, 0xFF7C3AED});
        rg.setCornerRadius(dp(18));
        rc.setBackground(rg);
        rc.addView(tv(t("curRank"), 13, 0xCCFFFFFF, false));
        rc.addView(tv(rank, 26, 0xFFFFFFFF, true));
        TextView st = tv(f("stats", pts, total, sp.getInt("stars", 0)), 13, 0xE6FFFFFF, false);
        st.setPadding(0, dp(4), 0, dp(10));
        rc.addView(st);
        // progress bar
        int prevAt = ri == RANK_COUNT - 1 ? nextAt - 200 : RANK_PTS[ri];
        float frac = Math.max(0f, Math.min(1f, (pts - prevAt) / (float) (nextAt - prevAt)));
        FrameLayout bar = new FrameLayout(this);
        GradientDrawable track = new GradientDrawable();
        track.setColor(0x40FFFFFF); track.setCornerRadius(dp(4));
        bar.setBackground(track);
        View fillV = new View(this);
        GradientDrawable fd = new GradientDrawable();
        fd.setColor(0xFFFFFFFF); fd.setCornerRadius(dp(4));
        fillV.setBackground(fd);
        bar.addView(fillV, new FrameLayout.LayoutParams(0, dp(8)));
        final View fv = fillV; final float ff = frac; final FrameLayout fbar = bar;
        bar.post(new Runnable() { public void run() {
            ViewGroup.LayoutParams p = fv.getLayoutParams(); p.width = (int) (fbar.getWidth() * ff); fv.setLayoutParams(p);
        }});
        rc.addView(bar, lp(-1, dp(8)));
        TextView nx = tv(f("toNext", nextAt - pts), 12, 0xCCFFFFFF, false);
        nx.setPadding(0, dp(8), 0, 0);
        rc.addView(nx);
        col.addView(rc, lp(-1, -2));

        // Continue card
        final int sd = sp.getInt("save_diff", -1);
        if (sd >= 0 && sp.getInt("save_level", 0) == sp.getInt("level" + sd, 1)) {
            TextView cont = tv(f("continue", dname(sd), sp.getInt("save_level", 1), fmt(sp.getLong("save_time", 0))), 16, 0xFFFFFFFF, true);
            cont.setBackground(bg(INK, 14));
            cont.setPadding(dp(18), dp(14), dp(18), dp(14));
            cont.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { startDifficulty(sd); } });
            LinearLayout.LayoutParams p = lp(-1, -2); p.topMargin = dp(14);
            col.addView(cont, p);
        }

        TextView h = tv(t("choose"), 16, INK, true);
        h.setPadding(0, dp(22), 0, dp(4));
        col.addView(h);

        for (int d = 0; d < 3; d++) {
            final int dd = d;
            LinearLayout card = new LinearLayout(this);
            card.setOrientation(LinearLayout.HORIZONTAL);
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(16), dp(16), dp(16), dp(16));
            card.setBackground(bg(0xFFFFFFFF, 16));
            card.setElevation(dp(1.5f));

            TextView badge = tv(dname(d).substring(0, 1), 20, 0xFFFFFFFF, true);
            badge.setGravity(Gravity.CENTER);
            GradientDrawable bd = new GradientDrawable();
            bd.setColor(DCOLOR[d]); bd.setCornerRadius(dp(14));
            badge.setBackground(bd);
            card.addView(badge, lp(dp(52), dp(52)));

            LinearLayout info = new LinearLayout(this);
            info.setOrientation(LinearLayout.VERTICAL);
            info.setPadding(dp(14), 0, 0, 0);
            int lvl = sp.getInt("level" + d, 1);
            info.addView(tv(f("lvTitle", dname(d), lvl), 18, INK, true));
            info.addView(tv(t("desc" + d), 13, MUTED, false));
            long best = sp.getLong("best" + d, 0);
            info.addView(tv(f("cardStats", sp.getInt("cleared" + d, 0), best > 0 ? fmt(best) : "--:--", clues(d, lvl)), 12, MUTED, false));
            card.addView(info, new LinearLayout.LayoutParams(0, -2, 1f));

            TextView go = tv("›", 28, DCOLOR[d], true);
            card.addView(go);
            card.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { startDifficulty(dd); } });
            LinearLayout.LayoutParams p = lp(-1, -2); p.topMargin = dp(12);
            col.addView(card, p);
        }

        col.addView(buildLikeCard());

        TextView tip = tv(t("tip"), 12, MUTED, false);
        tip.setPadding(dp(4), dp(22), dp(4), 0);
        tip.setLineSpacing(0, 1.3f);
        col.addView(tip);

        root.addView(sv);
    }

    /** Target number of given clues: fewer clues as level rises, within each difficulty band. */
    static int clues(int d, int level) {
        int k = level - 1;
        if (d == 0) return 44 - Math.min(k / 4, 6);   // 44 → 38
        if (d == 1) return 35 - Math.min(k / 5, 5);   // 35 → 30
        return 29 - Math.min(k / 6, 5);               // 29 → 24
    }

    static String fmt(long s) {
        if (s >= 3600) return String.format("%d:%02d:%02d", s / 3600, (s / 60) % 60, s % 60);
        return String.format("%02d:%02d", s / 60, s % 60);
    }

    // ---------- Game UI ----------
    void buildGame() {
        gameView = new LinearLayout(this);
        gameView.setOrientation(LinearLayout.VERTICAL);
        gameView.setPadding(dp(12), dp(10), dp(12), dp(14));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = tv(t("menu"), 16, PRIMARY, true);
        back.setPadding(dp(10), dp(8), dp(10), dp(8));
        back.setBackground(bg(0x00FFFFFF, 10));
        back.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { saveGame(); showMenu(); } });
        top.addView(back);
        titleTv = tv("", 18, INK, true);
        titleTv.setGravity(Gravity.CENTER);
        top.addView(titleTv, new LinearLayout.LayoutParams(0, -2, 1f));
        timerTv = tv("00:00", 16, INK, true);
        timerTv.setPadding(dp(10), dp(8), dp(10), dp(8));
        top.addView(timerTv);
        gameView.addView(top, lp(-1, -2));

        infoTv = tv("", 13, MUTED, false);
        infoTv.setGravity(Gravity.CENTER);
        infoTv.setPadding(0, dp(2), 0, dp(10));
        gameView.addView(infoTv, lp(-1, -2));

        FrameLayout boardWrap = new FrameLayout(this);
        board = new BoardView(this);
        board.listener = this;
        board.setElevation(dp(2));
        boardWrap.addView(board, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        statusTv = tv("", 16, MUTED, true);
        statusTv.setGravity(Gravity.CENTER);
        boardWrap.addView(statusTv, new FrameLayout.LayoutParams(-1, -1));
        gameView.addView(boardWrap, new LinearLayout.LayoutParams(-1, 0, 1f));

        LinearLayout tools = new LinearLayout(this);
        tools.setPadding(0, dp(14), 0, dp(10));
        String[] names = {"↶\n" + t("undo"), "⌫\n" + t("erase"), "✎\n" + t("notes"), "💡\n" + t("hint")};
        for (int i = 0; i < 4; i++) {
            final int k = i;
            TextView t = tv(names[i], 13, INK, true);
            t.setMaxLines(2);
            t.setEllipsize(android.text.TextUtils.TruncateAt.END);
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, dp(8), 0, dp(8));
            t.setBackground(bg(0xFFFFFFFF, 12));
            t.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { onTool(k); } });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1f);
            p.leftMargin = dp(4); p.rightMargin = dp(4);
            tools.addView(t, p);
            if (i == 2) notesBtn = t;
        }
        gameView.addView(tools, lp(-1, -2));

        LinearLayout nums = new LinearLayout(this);
        for (int n = 1; n <= 9; n++) {
            final int nn = n;
            TextView t = tv(String.valueOf(n), 26, PRIMARY, false);
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, dp(10), 0, dp(10));
            t.setBackground(bg(0xFFFFFFFF, 12));
            t.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { onNumber(nn); } });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1f);
            p.leftMargin = dp(2.5f); p.rightMargin = dp(2.5f);
            nums.addView(t, p);
            numBtns[n] = t;
        }
        gameView.addView(nums, lp(-1, -2));
    }

    void enterGame() {
        root.removeAllViews();
        root.addView(gameView);
        inGame = true;
        titleTv.setText(f("lvTitle", dname(diff), level));
        titleTv.setTextColor(DCOLOR[diff]);
        refresh();
    }

    void startDifficulty(int d) {
        diff = d;
        level = sp.getInt("level" + d, 1);
        if (sp.getInt("save_diff", -1) == d && sp.getInt("save_level", 0) == level && loadGame()) {
            enterGame();
        } else {
            newPuzzle();
        }
    }

    void newPuzzle() {
        generating = true;
        solved = false;
        puzzle = null;
        board.puzzle = null;
        board.sel = -1;
        undo.clear();
        enterGame();
        statusTv.setText(t("generating"));
        final int d = diff, lv = level;
        new Thread(new Runnable() {
            public void run() {
                // Fresh random seed every time, so each player (and each replay) gets a different board.
                // Difficulty still comes from clues(d, lv), so later levels stay harder.
                long seed = new java.security.SecureRandom().nextLong();
                final int[][] r = SudokuGen.generate(seed, clues(d, lv), d < 2, d == 2 ? 8 : 3);
                runOnUiThread(new Runnable() {
                    public void run() {
                        if (diff != d || level != lv) return;
                        puzzle = r[0];
                        solution = r[1];
                        cur = puzzle.clone();
                        notes = new int[81];
                        mistakes = 0; hints = 0; elapsed = 0;
                        notesMode = false;
                        generating = false;
                        statusTv.setText("");
                        refresh();
                    }
                });
            }
        }).start();
    }

    void refresh() {
        if (puzzle != null && !generating) {
            board.puzzle = puzzle; board.cur = cur; board.sol = solution; board.notes = notes;
            int[] cnt = new int[10];
            for (int i = 0; i < 81; i++) if (cur[i] != 0 && cur[i] == solution[i]) cnt[cur[i]]++;
            for (int n = 1; n <= 9; n++) {
                boolean done = cnt[n] >= 9;
                numBtns[n].setAlpha(done ? 0.25f : 1f);
                numBtns[n].setTextColor(notesMode ? MUTED : PRIMARY);
            }
        }
        notesBtn.setBackground(bg(notesMode ? PRIMARY : 0xFFFFFFFF, 12));
        notesBtn.setTextColor(notesMode ? 0xFFFFFFFF : INK);
        notesBtn.setText((notesMode ? "✎ ON\n" : "✎\n") + t("notes"));
        board.invalidate();
        updateInfo();
    }

    void updateInfo() {
        timerTv.setText(fmt(elapsed));
        int g = 0; if (puzzle != null) for (int v : puzzle) if (v != 0) g++;
        infoTv.setText(f("info", mistakes, hints, g));
    }

    @Override
    public void onCell(int i) {
        if (generating || puzzle == null) return;
        board.sel = i;
        board.invalidate();
    }

    void pushUndo(int cell) { undo.add(new Object[]{cell, cur[cell], notes.clone()}); if (undo.size() > 300) undo.remove(0); }

    void clearPeerNotes(int cell, int v) {
        int r = cell / 9, c = cell % 9, br = (r / 3) * 3, bc = (c / 3) * 3, bit = ~(1 << v);
        for (int k = 0; k < 9; k++) { notes[r * 9 + k] &= bit; notes[k * 9 + c] &= bit; }
        for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) notes[(br + y) * 9 + bc + x] &= bit;
    }

    void onNumber(int n) {
        int s = board.sel;
        if (solved || generating || puzzle == null || s < 0 || puzzle[s] != 0) return;
        if (notesMode) {
            if (cur[s] != 0) return;
            pushUndo(s);
            notes[s] ^= 1 << n;
        } else {
            if (cur[s] == n) return;
            pushUndo(s);
            cur[s] = n;
            notes[s] = 0;
            if (n != solution[s]) mistakes++;
            else clearPeerNotes(s, n);
        }
        refresh();
        checkSolved();
    }

    void onTool(int k) {
        if (solved || generating || puzzle == null) return;
        int s = board.sel;
        if (k == 0) {
            if (undo.isEmpty()) return;
            Object[] u = undo.remove(undo.size() - 1);
            int cell = (Integer) u[0];
            cur[cell] = (Integer) u[1];
            notes = (int[]) u[2];
            board.sel = cell;
        } else if (k == 1) {
            if (s < 0 || puzzle[s] != 0 || (cur[s] == 0 && notes[s] == 0)) return;
            pushUndo(s);
            cur[s] = 0; notes[s] = 0;
        } else if (k == 2) {
            notesMode = !notesMode;
        } else {
            int t = -1;
            if (s >= 0 && puzzle[s] == 0 && cur[s] != solution[s]) t = s;
            else {
                ArrayList<Integer> cand = new ArrayList<Integer>();
                for (int i = 0; i < 81; i++) if (cur[i] != solution[i]) cand.add(i);
                if (!cand.isEmpty()) t = cand.get(new Random().nextInt(cand.size()));
            }
            if (t < 0) return;
            pushUndo(t);
            cur[t] = solution[t];
            notes[t] = 0;
            clearPeerNotes(t, cur[t]);
            hints++;
            board.sel = t;
        }
        refresh();
        checkSolved();
    }

    void checkSolved() {
        for (int i = 0; i < 81; i++) if (cur[i] != solution[i]) return;
        solved = true;
        int stars = (mistakes == 0 && hints == 0) ? 3 : (mistakes + hints <= 3 ? 2 : 1);
        int gained = diff + 1;
        SharedPreferences.Editor e = sp.edit();
        e.putInt("level" + diff, level + 1);
        e.putInt("cleared" + diff, sp.getInt("cleared" + diff, 0) + 1);
        e.putInt("points", points() + gained);
        e.putInt("stars", sp.getInt("stars", 0) + stars);
        long best = sp.getLong("best" + diff, 0);
        if (best == 0 || elapsed < best) e.putLong("best" + diff, elapsed);
        e.remove("save_diff");
        e.apply();

        String starStr = stars == 3 ? "★★★" : stars == 2 ? "★★☆" : "★☆☆";
        new AlertDialog.Builder(this)
                .setTitle(f("winTitle", level))
                .setMessage(f("winMsg", starStr, fmt(elapsed), mistakes, hints, gained))
                .setCancelable(false)
                .setPositiveButton(t("next"), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) { level = sp.getInt("level" + diff, level + 1); newPuzzle(); }
                })
                .setNegativeButton(t("back"), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) { showMenu(); }
                })
                .show();
    }


    // ---------- Language ----------
    void chooseLanguage() {
        new AlertDialog.Builder(this)
                .setTitle(t("langTitle"))
                .setSingleChoiceItems(I18n.LANG_NAMES, I18n.lang, new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int which) {
                        I18n.lang = which;
                        sp.edit().putString("lang_code", I18n.CODES[which]).remove("lang").apply();
                        d.dismiss();
                        buildGame();
                        showMenu();
                    }
                })
                .show();
    }

    // ---------- Like ----------
    View buildLikeCard() {
        final boolean liked = sp.getBoolean("liked", false);
        LinearLayout card = new LinearLayout(this);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(16), dp(14), dp(14), dp(14));
        GradientDrawable cg = new GradientDrawable();
        cg.setColor(0xFFFFF1F2); cg.setCornerRadius(dp(16));
        card.setBackground(cg);
        LinearLayout txt = new LinearLayout(this);
        txt.setOrientation(LinearLayout.VERTICAL);
        txt.addView(tv(t("likeAsk"), 16, INK, true));
        txt.addView(tv(liked ? t("likedSub") : t("likeSub"), 13, MUTED, false));
        card.addView(txt, new LinearLayout.LayoutParams(0, -2, 1f));
        final TextView btn = tv((liked ? "❤ " : "♡ ") + (liked ? t("liked") : t("like")), 16, liked ? 0xFFFFFFFF : 0xFFE11D48, true);
        btn.setGravity(Gravity.CENTER);
        btn.setPadding(dp(18), dp(10), dp(18), dp(10));
        btn.setBackground(bg(liked ? 0xFFE11D48 : 0xFFFFFFFF, 22));
        btn.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                final boolean now = !sp.getBoolean("liked", false);
                sp.edit().putBoolean("liked", now).apply();
                btn.animate().scaleX(1.35f).scaleY(1.35f).setDuration(130).withEndAction(new Runnable() {
                    public void run() {
                        btn.animate().scaleX(1f).scaleY(1f).setDuration(160).withEndAction(new Runnable() {
                            public void run() { showMenu(); if (now) thankYou(); }
                        }).start();
                    }
                }).start();
            }
        });
        card.addView(btn);
        LinearLayout.LayoutParams p = lp(-1, -2); p.topMargin = dp(18);
        card.setLayoutParams(p);
        return card;
    }

    void thankYou() {
        new AlertDialog.Builder(this)
                .setTitle(t("thanksTitle"))
                .setMessage(t("thanksMsg"))
                .setPositiveButton(t("star"), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(REPO_URL))); } catch (Exception ignored) { }
                    }
                })
                .setNegativeButton(t("later"), null)
                .show();
    }

    // ---------- Persistence ----------
    static String enc(int[] a) { StringBuilder b = new StringBuilder(); for (int i = 0; i < a.length; i++) { if (i > 0) b.append(','); b.append(a[i]); } return b.toString(); }
    static int[] dec(String s) {
        if (s == null) return null;
        String[] p = s.split(",");
        if (p.length != 81) return null;
        int[] a = new int[81];
        for (int i = 0; i < 81; i++) a[i] = Integer.parseInt(p[i]);
        return a;
    }

    void saveGame() {
        if (!inGame || solved || generating || puzzle == null) return;
        sp.edit().putInt("save_diff", diff).putInt("save_level", level)
                .putString("save_p", enc(puzzle)).putString("save_s", enc(solution))
                .putString("save_c", enc(cur)).putString("save_n", enc(notes))
                .putLong("save_time", elapsed).putInt("save_m", mistakes).putInt("save_h", hints).apply();
    }

    boolean loadGame() {
        try {
            int[] p = dec(sp.getString("save_p", null)), s = dec(sp.getString("save_s", null));
            int[] c = dec(sp.getString("save_c", null)), n = dec(sp.getString("save_n", null));
            if (p == null || s == null || c == null || n == null) return false;
            puzzle = p; solution = s; cur = c; notes = n;
            elapsed = sp.getLong("save_time", 0);
            mistakes = sp.getInt("save_m", 0);
            hints = sp.getInt("save_h", 0);
            solved = false; generating = false; notesMode = false;
            undo.clear();
            board.sel = -1;
            statusTv.setText("");
            return true;
        } catch (Exception ex) {
            return false;
        }
    }
}
