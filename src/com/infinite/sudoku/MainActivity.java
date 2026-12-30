package com.infinite.sudoku;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Shows the web version (web/) from files inside the APK, so it plays offline from the first launch.
 * Pages are answered under the live site's own address; only /api/ requests reach the network, which
 * gives the app the same accounts, saved progress and leaderboard as the browser.
 */
public class MainActivity extends Activity {
    static final String HOST = "infinite-sudoku.li-haibin.workers.dev";
    static final int BG = 0xFFF5F7FB;

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100); // the board and keypad are laid out to fit the screen exactly
        web.addJavascriptInterface(new Bridge(getSharedPreferences("sudoku", MODE_PRIVATE)), "AndroidApp");
        web.setWebViewClient(new Client());
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl("https://" + HOST + "/");
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (!HOST.equals(url.getHost()) || path == null || path.startsWith("/api/")) return null;
            if (path.isEmpty() || path.equals("/")) path = "/index.html";
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-cache");
            try {
                InputStream file = getAssets().open("web" + path);
                return new WebResourceResponse(mime(path), "utf-8", 200, "OK", headers, file);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
            }
        }

        /** Anything outside the game, such as the GitHub link, opens in the phone's browser. */
        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            Uri uri = Uri.parse(url);
            if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
            if ("https".equals(uri.getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { /* no browser */ }
            }
            return true;
        }
    }

    static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    /** Hands progress saved by app versions 1.x to the web code, in the web version's format. */
    static class Bridge {
        private final SharedPreferences sp;
        Bridge(SharedPreferences sp) { this.sp = sp; }

        @JavascriptInterface
        public String oldProgress() {
            if (!sp.contains("points") && !sp.contains("save_diff") && !sp.contains("lang_code")) return "";
            try {
                JSONObject o = new JSONObject();
                o.put("points", sp.getInt("points", 0)).put("stars", sp.getInt("stars", 0)).put("liked", sp.getBoolean("liked", false));
                o.put("lang", sp.getString("lang_code", null));
                JSONArray level = new JSONArray(), cleared = new JSONArray(), best = new JSONArray();
                for (int d = 0; d < 3; d++) {
                    level.put(sp.getInt("level" + d, 1));
                    cleared.put(sp.getInt("cleared" + d, 0));
                    best.put(sp.getLong("best" + d, 0));
                }
                o.put("level", level).put("cleared", cleared).put("best", best);
                if (sp.getInt("save_diff", -1) >= 0) {
                    JSONObject g = new JSONObject();
                    g.put("diff", sp.getInt("save_diff", 0)).put("level", sp.getInt("save_level", 1));
                    g.put("puzzle", cells("save_p")).put("solution", cells("save_s")).put("cur", cells("save_c")).put("notes", cells("save_n"));
                    g.put("elapsed", sp.getLong("save_time", 0)).put("mistakes", sp.getInt("save_m", 0)).put("hints", sp.getInt("save_h", 0)).put("at", 0);
                    o.put("save", g);
                }
                return o.toString();
            } catch (JSONException e) {
                return "";
            }
        }

        private JSONArray cells(String key) throws JSONException { return new JSONArray("[" + sp.getString(key, "") + "]"); }
    }
}
