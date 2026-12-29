package io.github.phrixn.ontos;

import android.annotation.SuppressLint;
import android.content.Context;
import android.webkit.*;
import org.json.*;

/** A WebView showing one of our own bundled pages, wired to Core. */
class Panel extends WebView {
  interface Own { boolean act(String name, JSONArray args); } // actions only this window can do
  private final Own own;

  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  Panel(Context context, String page, Own own) {
    super(context);
    this.own = own;
    setBackgroundColor(0);
    setOverScrollMode(OVER_SCROLL_NEVER);
    WebSettings s = getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setTextZoom(100);
    s.setBlockNetworkLoads(true); // the pages are local; nothing is fetched from the web
    setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
    });
    addJavascriptInterface(new Object() {
      @JavascriptInterface public String init() { return Core.snapshot(); }
      @JavascriptInterface public void act(String name, String json) {
        Core.main.post(() -> {
          try {
            JSONArray args = new JSONArray(json);
            if (Panel.this.own == null || !Panel.this.own.act(name, args)) Core.act(name, args);
          } catch (JSONException ignored) { }
        });
      }
    }, "Android");
    Core.attach(this);
    loadUrl("file:///android_asset/" + page);
  }
  void send(String channel, Object data) {
    String json = data instanceof String ? JSONObject.quote((String) data) : String.valueOf(data);
    evaluateJavascript("window.__algae&&window.__algae(" + JSONObject.quote(channel) + "," + json + ")", null);
  }
  @Override public void destroy() {
    Core.detach(this);
    super.destroy();
  }
}
