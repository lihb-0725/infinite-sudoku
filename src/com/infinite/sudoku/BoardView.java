package com.infinite.sudoku;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.MotionEvent;
import android.view.View;

public class BoardView extends View {
    public interface Listener { void onCell(int index); }

    int[] puzzle, cur, sol, notes;
    int sel = -1;
    Listener listener;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint note = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;
    private final RectF rect = new RectF();

    public BoardView(Context ctx) {
        super(ctx);
        density = ctx.getResources().getDisplayMetrics().density;
        text.setTextAlign(Paint.Align.CENTER);
        note.setTextAlign(Paint.Align.CENTER);
        note.setTypeface(Typeface.DEFAULT);
    }

    @Override
    protected void onMeasure(int wSpec, int hSpec) {
        int w = MeasureSpec.getSize(wSpec);
        int h = MeasureSpec.getSize(hSpec);
        int s = w;
        if (MeasureSpec.getMode(hSpec) != MeasureSpec.UNSPECIFIED && h > 0 && h < s) s = h;
        setMeasuredDimension(s, s);
    }

    @Override
    protected void onDraw(Canvas c) {
        float size = Math.min(getWidth(), getHeight());
        float pad = 2 * density;
        float cs = (size - pad * 2) / 9f;
        fill.setColor(0xFFFFFFFF);
        rect.set(0, 0, size, size);
        c.drawRoundRect(rect, 10 * density, 10 * density, fill);
        if (puzzle == null) return;

        int sr = sel >= 0 ? sel / 9 : -1, sc = sel >= 0 ? sel % 9 : -1;
        int sb = sel >= 0 ? (sr / 3) * 3 + sc / 3 : -1;
        int sv = sel >= 0 ? cur[sel] : 0;

        for (int i = 0; i < 81; i++) {
            int r = i / 9, col = i % 9, b = (r / 3) * 3 + col / 3;
            int bg = 0;
            boolean wrong = cur[i] != 0 && cur[i] != sol[i];
            if (sel >= 0 && (r == sr || col == sc || b == sb)) bg = 0xFFE8EEF9;
            if (sv != 0 && cur[i] == sv) bg = 0xFFC9D8F6;
            if (wrong) bg = 0xFFFDE2E2;
            if (i == sel) bg = 0xFFA9C4F2;
            float x = pad + col * cs, y = pad + r * cs;
            if (bg != 0) {
                fill.setColor(bg);
                c.drawRect(x, y, x + cs, y + cs, fill);
            }
            if (cur[i] != 0) {
                text.setTextSize(cs * 0.62f);
                boolean given = puzzle[i] != 0;
                text.setTypeface(given ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
                text.setColor(given ? 0xFF1E293B : (wrong ? 0xFFDC2626 : 0xFF4F46E5));
                float ty = y + cs / 2 - (text.ascent() + text.descent()) / 2;
                c.drawText(String.valueOf(cur[i]), x + cs / 2, ty, text);
            } else if (notes[i] != 0) {
                note.setTextSize(cs * 0.27f);
                float sub = cs / 3f;
                for (int n = 1; n <= 9; n++) {
                    if ((notes[i] & (1 << n)) == 0) continue;
                    int nr = (n - 1) / 3, nc = (n - 1) % 3;
                    note.setColor(n == sv ? 0xFF4F46E5 : 0xFF64748B);
                    note.setFakeBoldText(n == sv);
                    float nx = x + nc * sub + sub / 2;
                    float ny = y + nr * sub + sub / 2 - (note.ascent() + note.descent()) / 2;
                    c.drawText(String.valueOf(n), nx, ny, note);
                }
            }
        }

        line.setColor(0xFFCBD5E1);
        line.setStrokeWidth(1 * density);
        for (int k = 1; k < 9; k++) {
            if (k % 3 == 0) continue;
            float p = pad + k * cs;
            c.drawLine(p, pad, p, pad + 9 * cs, line);
            c.drawLine(pad, p, pad + 9 * cs, p, line);
        }
        line.setColor(0xFF334155);
        line.setStrokeWidth(2.2f * density);
        for (int k = 0; k <= 9; k += 3) {
            float p = pad + k * cs;
            c.drawLine(p, pad - density, p, pad + 9 * cs + density, line);
            c.drawLine(pad - density, p, pad + 9 * cs + density, p, line);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() == MotionEvent.ACTION_DOWN && puzzle != null) {
            float size = Math.min(getWidth(), getHeight());
            float pad = 2 * density;
            float cs = (size - pad * 2) / 9f;
            int col = (int) ((e.getX() - pad) / cs), r = (int) ((e.getY() - pad) / cs);
            if (col >= 0 && col < 9 && r >= 0 && r < 9 && listener != null) listener.onCell(r * 9 + col);
            return true;
        }
        return super.onTouchEvent(e);
    }
}
