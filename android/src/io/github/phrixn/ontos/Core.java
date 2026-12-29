package io.github.phrixn.ontos;

import android.app.ActivityManager;
import android.content.*;
import android.content.pm.ResolveInfo;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.hardware.camera2.*;
import android.media.AudioManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.util.Base64;
import org.json.*;
import java.io.ByteArrayOutputStream;
import java.util.*;

/** State shared by the island, the app screen and the services; pages receive every change. */
final class Core {
  static final Handler main = new Handler(Looper.getMainLooper());
  private static Context app;
  private static final JSONObject state = new JSONObject();
  private static final List<Panel> pages = new ArrayList<>();
  private static boolean torch;

  static synchronized Context init(Context context) {
    if (app != null) return app;
    app = context.getApplicationContext();
    JSONObject settings = new JSONObject();
    try {
      settings.put("theme", "black").put("corners", 100).put("textScale", 100).put("motion", "fluid").put("island", true)
        .put("top", 4).put("hideLandscape", true).put("volumeInIsland", true).put("noteToasts", true).put("checkUpdates", true).put("recordMic", false)
        .put("wallAccent", true);
      JSONObject saved = new JSONObject(prefs().getString("settings", "{}"));
      for (Iterator<String> keys = saved.keys(); keys.hasNext(); ) { String k = keys.next(); settings.put(k, saved.get(k)); }
      state.put("settings", settings).put("notifications", new JSONArray()).put("version", version()).put("updateStatus", "").put("recording", 0).put("wall", wall()).put("lite", lite()).put("accent", "");
    } catch (JSONException e) { throw new IllegalStateException(e); }
    try {
      CameraManager cameras = (CameraManager) app.getSystemService(Context.CAMERA_SERVICE);
      cameras.registerTorchCallback(new CameraManager.TorchCallback() {
        @Override public void onTorchModeChanged(String id, boolean on) { torch = on; system(); }
      }, main);
    } catch (RuntimeException ignored) { }
    if (Build.VERSION.SDK_INT >= 27) Accent.watch(app);
    return app;
  }
  /** A small phone: the same things are shown, drawn with less work. */
  static boolean lite() {
    ActivityManager manager = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
    ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
    manager.getMemoryInfo(memory);
    return manager.isLowRamDevice() || memory.totalMem < 4_500_000_000L;
  }
  /** What kind of wallpaper file has been chosen, or "" for none. */
  static String wall() {
    return prefs().getString("file", "").isEmpty() ? "" : prefs().getBoolean("video", false) ? "video" : "picture";
  }
  static SharedPreferences prefs() { return app.getSharedPreferences("ontos", Context.MODE_PRIVATE); }
  static String version() {
    try { return app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionName; } catch (Exception e) { return "0"; }
  }
  static JSONObject settings() { return state.optJSONObject("settings"); }

  static void attach(Panel page) { pages.add(page); }
  static void detach(Panel page) { pages.remove(page); }
  static void set(final String key, final Object value) {
    main.post(() -> {
      try {
        Object next = value == null ? JSONObject.NULL : value;
        // the phone reports the same thing over and over: the pages only hear about changes
        if (!"settings".equals(key) && String.valueOf(next).equals(String.valueOf(state.opt(key)))) return;
        state.put(key, next);
        JSONObject patch = new JSONObject().put(key, state.get(key));
        for (Panel p : pages) p.send("state", patch);
      } catch (JSONException ignored) { }
    });
  }
  static void send(String channel, Object data) {
    main.post(() -> { for (Panel p : pages) p.send(channel, data); });
  }
  static String snapshot() {
    try { return new JSONObject().put("state", state).toString(); } catch (JSONException e) { return "{}"; }
  }

  // ---------- system ----------
  static AudioManager audio() { return (AudioManager) app.getSystemService(Context.AUDIO_SERVICE); }
  static int volume() {
    AudioManager a = audio();
    return Math.round(100f * a.getStreamVolume(AudioManager.STREAM_MUSIC) / Math.max(1, a.getStreamMaxVolume(AudioManager.STREAM_MUSIC)));
  }
  static int brightness() {
    return Math.round(100f * Settings.System.getInt(app.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, 128) / 255f);
  }
  static void system() {
    if (app == null) return;
    try {
      set("system", new JSONObject().put("volume", volume()).put("brightness", Math.min(100, brightness()))
        .put("canBrightness", Settings.System.canWrite(app)).put("torch", torch));
    } catch (JSONException ignored) { }
  }
  private static String png(Drawable icon) {
    Bitmap b = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888);
    icon.setBounds(0, 0, 72, 72);
    icon.draw(new Canvas(b));
    return dataUrl(b, Bitmap.CompressFormat.PNG);
  }
  static String dataUrl(Bitmap b, Bitmap.CompressFormat format) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    b.compress(format, 85, out);
    return "data:image/" + (format == Bitmap.CompressFormat.PNG ? "png" : "jpeg") + ";base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
  }
  private static void listApps() {
    new Thread(() -> {
      List<ResolveInfo> found = app.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
      Collections.sort(found, new ResolveInfo.DisplayNameComparator(app.getPackageManager()));
      JSONArray list = new JSONArray();
      for (ResolveInfo r : found) {
        try {
          list.put(new JSONObject().put("id", r.activityInfo.packageName).put("name", r.loadLabel(app.getPackageManager()).toString())
            .put("icon", png(r.loadIcon(app.getPackageManager()))));
        } catch (Exception ignored) { }
      }
      set("apps", list);
    }).start();
  }
  static void open(Intent intent) {
    try { app.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException ignored) { }
  }

  // ---------- actions asked for by a page ----------
  static void act(String name, JSONArray args) {
    switch (name) {
      case "update": {
        JSONObject patch = args.optJSONObject(0), settings = settings();
        if (patch == null) return;
        try {
          for (Iterator<String> keys = patch.keys(); keys.hasNext(); ) { String k = keys.next(); settings.put(k, patch.get(k)); }
        } catch (JSONException ignored) { }
        prefs().edit().putString("settings", settings.toString()).apply();
        set("settings", settings);
        if (IslandService.live != null) IslandService.live.refresh();
        break;
      }
      case "system": system(); break;
      case "volume": {
        AudioManager a = audio();
        a.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(args.optInt(0) * a.getStreamMaxVolume(AudioManager.STREAM_MUSIC) / 100f), 0);
        break;
      }
      case "brightness":
        if (Settings.System.canWrite(app)) {
          Settings.System.putInt(app.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
          Settings.System.putInt(app.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, Math.max(1, args.optInt(0) * 255 / 100));
        }
        break;
      case "torch": {
        try {
          CameraManager cameras = (CameraManager) app.getSystemService(Context.CAMERA_SERVICE);
          for (String id : cameras.getCameraIdList()) {
            Boolean flash = cameras.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
            if (flash != null && flash) { cameras.setTorchMode(id, !torch); break; }
          }
        } catch (Exception ignored) { }
        break;
      }
      case "panel": {
        String which = args.optString(0);
        open(new Intent("wifi".equals(which) ? Settings.ACTION_WIFI_SETTINGS : "bluetooth".equals(which) ? Settings.ACTION_BLUETOOTH_SETTINGS : Settings.ACTION_SOUND_SETTINGS));
        break;
      }
      case "global": if (IslandService.live != null) IslandService.live.global(args.optString(0)); break;
      case "record":
        if (RecordService.live != null) RecordService.live.finish();
        else open(new Intent(app, RecordActivity.class));
        break;
      case "apps": listApps(); break;
      case "launch": {
        Intent i = app.getPackageManager().getLaunchIntentForPackage(args.optString(0));
        if (i != null) open(i);
        break;
      }
      case "media": NotesService.media(args.optString(0), args.optDouble(1)); break;
      case "dismiss": NotesService.dismiss(args.optString(0)); break;
      case "openNote": NotesService.open(args.optString(0)); break;
      case "readClip": {
        ClipboardManager c = (ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE);
        ClipData data = c.getPrimaryClip();
        // skip what password managers mark as secret
        boolean secret = data != null && data.getDescription().getExtras() != null
          && data.getDescription().getExtras().getBoolean("android.content.extra.IS_SENSITIVE");
        if (!secret && data != null && data.getItemCount() > 0 && data.getItemAt(0).getText() != null) send("clip", data.getItemAt(0).getText().toString());
        break;
      }
      case "copy": ((ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("algae", args.optString(0))); break;
      case "home": open(new Intent(app, MainActivity.class)); break;
      case "checkUpdate": Updater.check(app, true); break;
      case "installUpdate": Updater.install(app); break;
      default: break;
    }
  }
}
