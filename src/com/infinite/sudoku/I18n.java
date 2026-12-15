package com.infinite.sudoku;

import java.util.HashMap;
import java.util.Locale;

/** Tiny in-app translation table: index 0 = 中文, 1 = English, 2 = Polski. */
public final class I18n {
    public static final String[] LANG_NAMES = {"中文", "English", "Polski"};
    public static int lang = 1;
    private static final HashMap<String, String[]> M = new HashMap<String, String[]>();

    private static void p(String k, String zh, String en, String pl) { M.put(k, new String[]{zh, en, pl}); }

    static {
        p("app", "无限数独", "Infinite Sudoku", "Nieskończone Sudoku");
        p("subtitle", "三档难度 · 关卡无限 · 越往后越难", "3 difficulties · endless levels · harder as you climb", "3 poziomy trudności · nieskończone etapy · coraz trudniej");
        p("d0", "简单", "Easy", "Łatwy");
        p("d1", "中等", "Medium", "Średni");
        p("d2", "困难", "Hard", "Trudny");
        p("desc0", "适合热身，线索充足", "Warm-up with plenty of clues", "Rozgrzewka, dużo podpowiedzi w planszy");
        p("desc1", "需要一些推理技巧", "Needs some deduction", "Wymaga trochę logiki");
        p("desc2", "线索稀少，考验逻辑", "Few clues, real logic test", "Mało cyfr, prawdziwy test logiki");
        p("r0", "数独新手", "Rookie", "Nowicjusz");
        p("r1", "初窥门径", "Apprentice", "Uczeń");
        p("r2", "渐入佳境", "Rising", "Wschodząca gwiazda");
        p("r3", "驾轻就熟", "Skilled", "Wprawny");
        p("r4", "炉火纯青", "Expert", "Ekspert");
        p("r5", "登峰造极", "Elite", "Elita");
        p("r6", "数独宗师", "Grandmaster", "Arcymistrz");
        p("r7", "传奇", "Legend", "Legenda");
        p("legendLv", "传奇 Lv.%d", "Legend Lv.%d", "Legenda poz. %d");
        p("curRank", "当前段位", "Current rank", "Aktualna ranga");
        p("stats", "积分 %d · 已通关 %d 局 · ★ %d", "%d pts · %d cleared · ★ %d", "%d pkt · ukończono %d · ★ %d");
        p("toNext", "距下一段位还差 %d 分（简单+1 / 中等+2 / 困难+3）", "%d pts to next rank (Easy +1 / Medium +2 / Hard +3)", "Do następnej rangi: %d pkt (Łatwy +1 / Średni +2 / Trudny +3)");
        p("continue", "▶  继续：%s · 第 %d 关  (%s)", "▶  Continue: %s · Level %d  (%s)", "▶  Kontynuuj: %s · Poziom %d  (%s)");
        p("choose", "选择难度", "Choose difficulty", "Wybierz poziom");
        p("lvTitle", "%s · 第 %d 关", "%s · Level %d", "%s · Poziom %d");
        p("cardStats", "已通关 %d  ·  最快 %s  ·  初始数字 %d", "Cleared %d  ·  Best %s  ·  Clues %d", "Ukończono %d  ·  Rekord %s  ·  Cyfry %d");
        p("tip", "玩法：点格子后点数字填写；“笔记”模式可记录候选数；填错会标红并计入错误。无错误、无提示通关得 ★★★。",
                "How to play: tap a cell, then a number. Use Notes to pencil in candidates. Wrong entries turn red and count as mistakes. Finish with no mistakes and no hints for ★★★.",
                "Jak grać: dotknij pola, potem cyfry. Tryb Notatki pozwala zapisać kandydatów. Błędne cyfry są czerwone i liczą się jako błędy. Bez błędów i podpowiedzi zdobywasz ★★★.");
        p("menu", "‹ 菜单", "‹ Menu", "‹ Menu");
        p("undo", "↶ 撤销", "↶ Undo", "↶ Cofnij");
        p("erase", "⌫ 擦除", "⌫ Erase", "⌫ Wymaż");
        p("notes", "✎ 笔记", "✎ Notes", "✎ Notatki");
        p("notesOn", "✎ 笔记 开", "✎ Notes ON", "✎ Notatki WŁ");
        p("hint", "💡 提示", "💡 Hint", "💡 Podpowiedź");
        p("generating", "正在生成题目…", "Generating puzzle…", "Generowanie planszy…");
        p("info", "错误 %d   ·   提示 %d   ·   初始数字 %d", "Mistakes %d   ·   Hints %d   ·   Clues %d", "Błędy %d   ·   Podpowiedzi %d   ·   Cyfry %d");
        p("winTitle", "🎉 第 %d 关通过！", "🎉 Level %d cleared!", "🎉 Poziom %d ukończony!");
        p("winMsg", "%s\n\n用时 %s\n错误 %d 次 · 提示 %d 次\n段位积分 +%d", "%s\n\nTime %s\nMistakes %d · Hints %d\nRank points +%d", "%s\n\nCzas %s\nBłędy %d · Podpowiedzi %d\nPunkty rangi +%d");
        p("next", "下一关", "Next level", "Następny poziom");
        p("back", "返回菜单", "Back to menu", "Wróć do menu");
        p("langTitle", "选择语言", "Choose language", "Wybierz język");
        p("likeAsk", "喜欢这个游戏吗？", "Enjoying the game?", "Podoba Ci się gra?");
        p("likeSub", "点个赞支持一下 ❤", "Give it a like ❤", "Zostaw polubienie ❤");
        p("likedSub", "你已点赞，谢谢支持！", "You liked it, thank you!", "Polubiono, dziękujemy!");
        p("like", "点赞", "Like", "Lubię");
        p("liked", "已赞", "Liked", "Polubiono");
        p("thanksTitle", "感谢你的点赞！❤", "Thanks for the like! ❤", "Dzięki za polubienie! ❤");
        p("thanksMsg", "如果愿意，也可以去 GitHub 给项目点个 Star，让更多人看到。", "If you'd like, star the project on GitHub so more people can find it.", "Jeśli chcesz, daj projektowi gwiazdkę na GitHubie, aby więcej osób go znalazło.");
        p("star", "去 GitHub 点 Star", "Star on GitHub", "Gwiazdka na GitHubie");
        p("later", "以后再说", "Maybe later", "Może później");
    }

    public static String t(String k) {
        String[] v = M.get(k);
        return v == null ? k : v[lang];
    }

    public static String f(String k, Object... args) { return String.format(t(k), args); }

    public static int systemDefault() {
        String l = Locale.getDefault().getLanguage();
        if ("zh".equals(l)) return 0;
        if ("pl".equals(l)) return 2;
        return 1;
    }
}
