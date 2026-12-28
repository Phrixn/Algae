package io.github.phrixn.ontos;

import android.accessibilityservice.AccessibilityService;
import android.app.KeyguardManager;
import android.content.*;
import android.content.res.Configuration;
import android.database.ContentObserver;
import android.graphics.PixelFormat;
import android.media.AudioManager;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.view.accessibility.AccessibilityEvent;
import org.json.*;

/** The island. An accessibility overlay is the one kind of window Android lets sit above the status bar. */
public class IslandService extends AccessibilityService {
  static IslandService live;
  private WindowManager windows;
  private Panel page;
  private WindowManager.LayoutParams at;
  private boolean open;
  private int lastVolume = -1;

  private final BroadcastReceiver receiver = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) {
      if ("android.media.VOLUME_CHANGED_ACTION".equals(i.getAction())) volumeChanged(); else refresh();
    }
  };
  private final ContentObserver brightness = new ContentObserver(Core.main) {
    @Override public void onChange(boolean self) {
      Core.system();
      int mode = Settings.System.getInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE, 0);
      if (mode == 0 && !open) level("sun", Math.min(100, Core.brightness()));
    }
  };
  private final Runnable updates = new Runnable() {
    @Override public void run() {
      if (Core.settings().optBoolean("checkUpdates")) Updater.check(IslandService.this, false);
      Core.main.postDelayed(this, 4 * 3600 * 1000L);
    }
  };

  @Override protected void onServiceConnected() {
    Core.init(this);
    live = this;
    windows = (WindowManager) getSystemService(WINDOW_SERVICE);
    IntentFilter filter = new IntentFilter("android.media.VOLUME_CHANGED_ACTION");
    filter.addAction(Intent.ACTION_SCREEN_OFF);
    filter.addAction(Intent.ACTION_SCREEN_ON);
    filter.addAction(Intent.ACTION_USER_PRESENT);
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED);
    else registerReceiver(receiver, filter);
    getContentResolver().registerContentObserver(Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS), false, brightness);
    lastVolume = Core.volume();

    at = new WindowManager.LayoutParams(dp(170), dp(36), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      PixelFormat.TRANSLUCENT);
    at.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
    if (Build.VERSION.SDK_INT >= 28) at.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    page = new Panel(this, "island.html", this::own);
    page.setOnTouchListener((v, e) -> {
      if (e.getAction() == MotionEvent.ACTION_OUTSIDE && open) page.send("close", new JSONObject());
      return false;
    });
    windows.addView(page, at);
    refresh();
    Core.system();
    Core.main.postDelayed(updates, 15000);
  }

  private boolean own(String name, JSONArray args) {
    if (!"size".equals(name)) return false;
    at.width = dp(args.optInt(0));
    at.height = dp(args.optInt(1));
    boolean now = args.optBoolean(2);
    if (now != open) {
      open = now;
      if (open) at.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; // lets the keyboard and clipboard work
      else at.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
    }
    blur();
    apply();
    return true;
  }
  // glass themes: Android 12 and later can blur what is behind, on devices that allow it
  private void blur() {
    if (Build.VERSION.SDK_INT < 31) return;
    String theme = Core.settings().optString("theme");
    boolean glass = "glass".equals(theme) || "acrylic".equals(theme) || "candy".equals(theme);
    boolean can = windows.isCrossWindowBlurEnabled();
    if (glass && open && can) { at.flags |= WindowManager.LayoutParams.FLAG_BLUR_BEHIND; at.setBlurBehindRadius(dp(22)); }
    else { at.flags &= ~WindowManager.LayoutParams.FLAG_BLUR_BEHIND; at.setBlurBehindRadius(0); }
    Core.set("blur", glass && open && can); // the page is more solid when nothing blurs behind it
  }
  private void apply() { if (page != null && page.isAttachedToWindow()) windows.updateViewLayout(page, at); }

  /** Position and visibility. Hidden on the lock screen so nothing private shows there. */
  void refresh() {
    if (page == null) return;
    JSONObject s = Core.settings();
    boolean locked = ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked();
    boolean wide = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE
      && getResources().getConfiguration().smallestScreenWidthDp < 600; // tablets keep it in landscape
    boolean show = s.optBoolean("island") && !locked && !(wide && s.optBoolean("hideLandscape"));
    page.setVisibility(show ? View.VISIBLE : View.GONE);
    at.y = dp(s.optInt("top"));
    if (!show && open) page.send("close", new JSONObject());
    blur();
    apply();
  }
  @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); refresh(); }

  private void level(String icon, int value) {
    try { page.send("level", new JSONObject().put("icon", icon).put("level", value)); } catch (JSONException ignored) { }
  }
  private void volumeChanged() {
    int v = Core.volume();
    Core.system();
    if (v != lastVolume && !open) level("vol", v);
    lastVolume = v;
  }
  // While media plays the volume keys are handled here, so only the island shows the level.
  @Override protected boolean onKeyEvent(KeyEvent e) {
    int key = e.getKeyCode();
    if (key != KeyEvent.KEYCODE_VOLUME_UP && key != KeyEvent.KEYCODE_VOLUME_DOWN) return false;
    AudioManager a = Core.audio();
    if (page == null || page.getVisibility() != View.VISIBLE || !Core.settings().optBoolean("volumeInIsland")
      || !a.isMusicActive() || a.getMode() != AudioManager.MODE_NORMAL) return false;
    if (e.getAction() == KeyEvent.ACTION_DOWN) {
      a.adjustStreamVolume(AudioManager.STREAM_MUSIC, key == KeyEvent.KEYCODE_VOLUME_UP ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, 0);
      level("vol", Core.volume());
    }
    return true;
  }

  void global(String what) {
    page.send("close", new JSONObject());
    Core.main.postDelayed(() -> {
      if ("shot".equals(what) && Build.VERSION.SDK_INT >= 28) performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT);
      else if ("lock".equals(what) && Build.VERSION.SDK_INT >= 28) performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN);
      else if ("quick".equals(what)) performGlobalAction(GLOBAL_ACTION_QUICK_SETTINGS);
    }, 450);
  }

  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
  @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
  @Override public void onInterrupt() { }
  @Override public boolean onUnbind(Intent intent) {
    live = null;
    Core.main.removeCallbacks(updates);
    try { unregisterReceiver(receiver); } catch (IllegalArgumentException ignored) { }
    getContentResolver().unregisterContentObserver(brightness);
    if (page != null) { windows.removeView(page); page.destroy(); page = null; }
    return false;
  }
}
