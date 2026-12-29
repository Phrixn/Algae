package io.github.phrixn.ontos;

import android.accessibilityservice.AccessibilityService;
import android.app.KeyguardManager;
import android.content.*;
import android.content.res.Configuration;
import android.database.ContentObserver;
import android.graphics.*;
import android.hardware.HardwareBuffer;
import android.media.AudioManager;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.view.accessibility.AccessibilityEvent;
import org.json.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The island. An accessibility overlay is the one kind of window Android lets sit above the status bar. */
public class IslandService extends AccessibilityService {
  static IslandService live;
  private WindowManager windows;
  private Panel page;
  private WindowManager.LayoutParams at, tapAt;
  private View tap; // the only part that takes touches while the island is closed
  private boolean shown;
  private boolean open;
  private int lastVolume = -1;

  private final BroadcastReceiver receiver = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) {
      if ("android.media.VOLUME_CHANGED_ACTION".equals(i.getAction())) volumeChanged(); else refresh();
    }
  };
  private final ContentObserver brightness = new ContentObserver(Core.main) {
    @Override public void onChange(boolean self) {
      int mode = Settings.System.getInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE, 0);
      if (mode != 0 && !open) return; // automatic brightness changes all the time: nothing to show
      Core.system();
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

    // The page's window keeps one size, so the island can grow and shrink inside it without jumping.
    // While closed it lets every touch through, and a small invisible view over the pill passes taps on to it.
    at = window(dp(360), dp(340), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
      | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
    tapAt = window(dp(170), dp(34), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
    page = new Panel(this, "island.html", this::own);
    page.setOnTouchListener((v, e) -> {
      if (e.getAction() == MotionEvent.ACTION_OUTSIDE && open) page.send("close", new JSONObject());
      return false;
    });
    tap = new View(this);
    tap.setOnTouchListener((v, e) -> {
      MotionEvent copy = MotionEvent.obtain(e);
      copy.offsetLocation((page.getWidth() - tap.getWidth()) / 2f, 0);
      page.dispatchTouchEvent(copy);
      copy.recycle();
      return true;
    });
    windows.addView(page, at);
    windows.addView(tap, tapAt);
    refresh();
    Core.system();
    Core.main.postDelayed(updates, 15000);
  }
  private WindowManager.LayoutParams window(int w, int h, int flags) {
    WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      flags | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
    p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
    if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    return p;
  }

  private boolean own(String name, JSONArray args) {
    if ("frost".equals(name)) { frost(args.optInt(0), args.optInt(1)); return true; }
    if (!"size".equals(name)) return false;
    tapAt.width = dp(args.optInt(0));
    tapAt.height = dp(args.optInt(1));
    open = args.optBoolean(2);
    at.width = dp(args.optInt(3));
    at.height = dp(args.optInt(4));
    int closed = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
    if (open) at.flags &= ~closed; // touches, the keyboard and the clipboard work while open
    else at.flags |= closed;
    tap.setVisibility(shown && !open ? View.VISIBLE : View.GONE);
    apply();
    return true;
  }

  // Glass themes: a picture of what is behind the panel, which the page blurs. It stays in memory and is never saved.
  private void frost(int w, int h) {
    if (Build.VERSION.SDK_INT < 30) { page.send("frost", ""); return; }
    page.setAlpha(0); // keep the pill itself out of the picture
    Core.main.postDelayed(() -> {
      try {
        takeScreenshot(Display.DEFAULT_DISPLAY, worker, new TakeScreenshotCallback() {
          @Override public void onSuccess(ScreenshotResult result) {
            String url = "";
            try (HardwareBuffer buffer = result.getHardwareBuffer()) {
              Bitmap all = Bitmap.wrapHardwareBuffer(buffer, result.getColorSpace()).copy(Bitmap.Config.ARGB_8888, false);
              url = behind(all, dp(w), dp(h));
            } catch (RuntimeException ignored) { }
            final String picture = url;
            Core.main.post(() -> frosted(picture));
          }
          @Override public void onFailure(int error) { Core.main.post(() -> frosted("")); }
        });
      } catch (RuntimeException e) { frosted(""); } // not allowed until the island is switched off and on once
    }, 80);
  }
  private void frosted(String url) {
    if (page == null) return;
    page.setAlpha(1);
    page.send("frost", url);
  }
  // the screenshot is cut and compressed away from the thread that draws
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  // the panel's part of the screen with a margin for the blur, shrunk: it is going to be blurred anyway
  private String behind(Bitmap all, int w, int h) {
    float scale = Core.lite() ? 0.25f : 0.34f;
    int edge = dp(24), left = (all.getWidth() - w) / 2 - edge, top = at.y - edge, width = w + 2 * edge, height = h + 2 * edge;
    Bitmap part = Bitmap.createBitmap(Math.round(width * scale), Math.round(height * scale), Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(part);
    Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    paint.setShader(new BitmapShader(all, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
    canvas.scale(scale, scale);
    canvas.translate(-left, -top);
    canvas.drawRect(left, top, left + width, top + height, paint);
    return Core.dataUrl(part, Bitmap.CompressFormat.JPEG);
  }
  private void apply() {
    if (page != null && page.isAttachedToWindow()) windows.updateViewLayout(page, at);
    if (tap != null && tap.isAttachedToWindow()) windows.updateViewLayout(tap, tapAt);
  }

  /** Position and visibility. Hidden on the lock screen so nothing private shows there. */
  void refresh() {
    if (page == null) return;
    JSONObject s = Core.settings();
    boolean locked = ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isKeyguardLocked();
    boolean wide = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE
      && getResources().getConfiguration().smallestScreenWidthDp < 600; // tablets keep it in landscape
    boolean awake = ((PowerManager) getSystemService(POWER_SERVICE)).isInteractive();
    // nothing is drawn or animated while the screen is off
    if (awake) page.onResume(); else page.onPause();
    boolean show = s.optBoolean("island") && !locked && !(wide && s.optBoolean("hideLandscape"));
    shown = show;
    page.setVisibility(show ? View.VISIBLE : View.GONE);
    tap.setVisibility(show && !open ? View.VISIBLE : View.GONE);
    at.y = tapAt.y = dp(s.optInt("top"));
    if (!show && open) page.send("close", new JSONObject());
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
    worker.shutdown();
    try { unregisterReceiver(receiver); } catch (IllegalArgumentException ignored) { }
    getContentResolver().unregisterContentObserver(brightness);
    if (tap != null) { windows.removeView(tap); tap = null; }
    if (page != null) { windows.removeView(page); page.destroy(); page = null; }
    return false;
  }
}
