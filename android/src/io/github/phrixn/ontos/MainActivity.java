package io.github.phrixn.ontos;

import android.app.Activity;
import android.app.WallpaperManager;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import org.json.*;

/** The app screen: permissions, looks, wallpaper and updates. */
public class MainActivity extends Activity {
  private Panel page;

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    Core.init(this);
    page = new Panel(this, "home.html", this::own);
    page.setFitsSystemWindows(true);
    setContentView(page);
    if (getIntent().getBooleanExtra("update", false)) Core.main.postDelayed(() -> Updater.check(this, true), 500);
  }
  @Override protected void onResume() {
    super.onResume();
    permissions();
    if (Core.settings().optBoolean("checkUpdates")) Updater.check(this, false);
  }
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (i.getBooleanExtra("update", false)) Updater.check(this, true);
  }
  @Override protected void onDestroy() { page.destroy(); super.onDestroy(); }

  private boolean listed(String key) {
    String all = Settings.Secure.getString(getContentResolver(), key);
    return all != null && all.contains(getPackageName() + "/");
  }
  private void permissions() {
    try {
      Core.set("wall", Core.wall());
      Core.set("perms", new JSONObject()
        .put("island", listed("enabled_accessibility_services"))
        .put("notes", listed("enabled_notification_listeners"))
        .put("brightness", Settings.System.canWrite(this))
        .put("notify", Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == 0)
        .put("install", getPackageManager().canRequestPackageInstalls()));
    } catch (JSONException ignored) { }
  }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) { permissions(); }

  private boolean own(String name, JSONArray args) {
    Uri me = Uri.parse("package:" + getPackageName());
    switch (name) {
      case "grant": {
        String what = args.optString(0);
        if ("island".equals(what)) Core.open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        else if ("notes".equals(what)) Core.open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        else if ("brightness".equals(what)) Core.open(new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, me));
        else if ("install".equals(what)) Core.open(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, me));
        else if ("notify".equals(what) && Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 1);
        else if ("mic".equals(what)) {
          if (checkSelfPermission("android.permission.RECORD_AUDIO") != 0) requestPermissions(new String[] {"android.permission.RECORD_AUDIO"}, 3);
        }
        else if ("restricted".equals(what)) Core.open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me));
        return true;
      }
      case "pickWallpaper":
        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
          .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"video/*", "image/*"}), 2);
        return true;
      case "setWallpaper":
        try {
          startActivity(new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER)
            .putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, new ComponentName(this, Wallpaper.class)));
        } catch (ActivityNotFoundException e) {
          Core.open(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER));
        }
        return true;
      default: return false;
    }
  }
  @Override protected void onActivityResult(int request, int result, Intent data) {
    if (request != 2 || result != RESULT_OK || data == null || data.getData() == null) return;
    Uri uri = data.getData();
    getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
    String type = getContentResolver().getType(uri);
    Core.prefs().edit().putString("file", uri.toString()).putBoolean("video", type != null && type.startsWith("video/"))
      .putLong("picked", System.currentTimeMillis()).apply();
    Core.set("wall", Core.wall());
  }
}
