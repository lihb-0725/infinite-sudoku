package com.infinite.sudoku;

import java.util.Random;

/** Sudoku generator (deterministic for a given seed; the app passes a random seed per puzzle): full grid by randomized backtracking, then clue removal keeping a unique solution. */
public final class SudokuGen {

    /** @return {puzzle, solution} */
    public static int[][] generate(long seed, int targetClues, boolean symmetric, int attempts) {
        Random r = new Random(seed);
        int[] sol = new int[81];
        fill(sol, 0, r);
        int[] best = null;
        int bestClues = 99;
        for (int a = 0; a < attempts; a++) {
            int[] p = sol.clone();
            int clues = 81;
            int[] order = perm(r);
            for (int k = 0; k < 81 && clues > targetClues; k++) {
                int i = order[k];
                if (p[i] == 0) continue;
                int j = 80 - i;
                if (symmetric && j != i && p[j] != 0) {
                    if (clues - 2 < targetClues) continue;
                    int vi = p[i], vj = p[j];
                    p[i] = 0; p[j] = 0;
                    if (count(p, 2) != 1) { p[i] = vi; p[j] = vj; } else clues -= 2;
                } else {
                    int vi = p[i];
                    p[i] = 0;
                    if (count(p, 2) != 1) p[i] = vi; else clues--;
                }
            }
            if (clues < bestClues) { bestClues = clues; best = p; }
            if (clues <= targetClues) break;
        }
        return new int[][]{best, sol};
    }

    private static int[] perm(Random r) {
        int[] o = new int[81];
        for (int i = 0; i < 81; i++) o[i] = i;
        for (int i = 80; i > 0; i--) { int j = r.nextInt(i + 1); int t = o[i]; o[i] = o[j]; o[j] = t; }
        return o;
    }

    private static boolean ok(int[] g, int pos, int v) {
        int row = pos / 9, col = pos % 9;
        for (int k = 0; k < 9; k++) {
            if (g[row * 9 + k] == v || g[k * 9 + col] == v) return false;
        }
        int br = (row / 3) * 3, bc = (col / 3) * 3;
        for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) if (g[(br + y) * 9 + bc + x] == v) return false;
        return true;
    }

    private static boolean fill(int[] g, int pos, Random r) {
        if (pos == 81) return true;
        int[] d = {1, 2, 3, 4, 5, 6, 7, 8, 9};
        for (int i = 8; i > 0; i--) { int j = r.nextInt(i + 1); int t = d[i]; d[i] = d[j]; d[j] = t; }
        for (int v : d) {
            if (ok(g, pos, v)) {
                g[pos] = v;
                if (fill(g, pos + 1, r)) return true;
                g[pos] = 0;
            }
        }
        return false;
    }

    /** Count solutions, stopping at limit. */
    public static int count(int[] g0, int limit) {
        int[] g = g0.clone();
        int[] row = new int[9], col = new int[9], box = new int[9];
        for (int i = 0; i < 81; i++) {
            int v = g[i];
            if (v != 0) {
                int b = 1 << v, r = i / 9, c = i % 9;
                row[r] |= b; col[c] |= b; box[(r / 3) * 3 + c / 3] |= b;
            }
        }
        return search(g, row, col, box, limit);
    }

    private static int search(int[] g, int[] row, int[] col, int[] box, int limit) {
        int best = -1, bestMask = 0, bestCnt = 10;
        for (int i = 0; i < 81; i++) {
            if (g[i] != 0) continue;
            int r = i / 9, c = i % 9;
            int m = ~(row[r] | col[c] | box[(r / 3) * 3 + c / 3]) & 0x3FE;
            int n = Integer.bitCount(m);
            if (n == 0) return 0;
            if (n < bestCnt) { best = i; bestMask = m; bestCnt = n; if (n == 1) break; }
        }
        if (best < 0) return 1;
        int r = best / 9, c = best % 9, bx = (r / 3) * 3 + c / 3, total = 0;
        for (int v = 1; v <= 9; v++) {
            int b = 1 << v;
            if ((bestMask & b) == 0) continue;
            g[best] = v; row[r] |= b; col[c] |= b; box[bx] |= b;
            total += search(g, row, col, box, limit - total);
            g[best] = 0; row[r] &= ~b; col[c] &= ~b; box[bx] &= ~b;
            if (total >= limit) return total;
        }
        return total;
    }
}
