package io.github.phrixn.ontos;

import android.app.*;
import android.content.*;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import org.json.*;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** New versions are GitHub releases of the project with algae.apk attached. */
final class Updater {
  private static final String REPO = "Phrixn/Algae";
  private static volatile JSONObject found;
  private static volatile boolean busy;

  static boolean newer(String a, String b) {
    String[] x = a.replaceFirst("^v", "").split("\\."), y = b.replaceFirst("^v", "").split("\\.");
    for (int i = 0; i < 3; i++) {
      int p = number(x, i), q = number(y, i);
      if (p != q) return p > q;
    }
    return false;
  }
  private static int number(String[] parts, int i) {
    try { return i < parts.length ? Integer.parseInt(parts[i].replaceAll("\\D", "")) : 0; } catch (NumberFormatException e) { return 0; }
  }
  /** GitHub ignores the capitals in a project name, so the address check must too. */
  private static boolean ours(String url) {
    String start = "https://github.com/" + REPO + "/releases/download/";
    return url.regionMatches(true, 0, start, 0, start.length());
  }
  private static byte[] get(String url) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setConnectTimeout(15000);
    c.setReadTimeout(30000);
    c.setRequestProperty("User-Agent", "algae");
    try {
      if (c.getResponseCode() != 200) throw new IOException("GitHub answered " + c.getResponseCode());
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      try (InputStream in = c.getInputStream()) {
        byte[] buffer = new byte[16384];
        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
      }
      return out.toByteArray();
    } finally { c.disconnect(); }
  }
  static void check(Context context, boolean asked) {
    Context app = Core.init(context);
    if (asked) Core.set("updateStatus", "Checking…");
    new Thread(() -> {
      try {
        JSONObject release = new JSONObject(new String(get("https://api.github.com/repos/" + REPO + "/releases/latest"), "UTF-8"));
        String version = release.optString("tag_name").replaceFirst("^v", "");
        JSONArray assets = release.optJSONArray("assets");
        JSONObject apk = null;
        for (int i = 0; assets != null && i < assets.length(); i++)
          if ("algae.apk".equals(assets.getJSONObject(i).optString("name"))) apk = assets.getJSONObject(i);
        boolean is = apk != null && newer(version, Core.version())
          && ours(apk.optString("browser_download_url"));
        found = is ? apk.put("version", version) : null;
        Core.set("update", is ? new JSONObject().put("version", version) : null);
        Core.set("updateStatus", !is && asked ? "You have the newest version." : "");
        if (is && (asked || !version.equals(Core.prefs().getString("announced", "")))) {
          Core.prefs().edit().putString("announced", version).apply();
          Core.send("toast", new JSONObject().put("kind", "update").put("title", "Algae " + version + " is out"));
          notification(app, version);
        }
      } catch (Exception e) {
        if (asked) Core.set("updateStatus", "Could not reach GitHub. Try again later.");
      }
    }).start();
  }
  private static void notification(Context app, String version) {
    NotificationManager m = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
    m.createNotificationChannel(new NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_DEFAULT));
    Intent open = new Intent(app, MainActivity.class).putExtra("update", true);
    PendingIntent tap = PendingIntent.getActivity(app, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    try {
      m.notify(1, new Notification.Builder(app, "updates").setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("Algae " + version + " is out").setContentText("Tap to update now.").setContentIntent(tap).setAutoCancel(true).build());
    } catch (SecurityException ignored) { } // notifications not allowed
  }
  static void install(Context context) {
    Context app = Core.init(context);
    JSONObject apk = found;
    if (apk == null || busy) return;
    if (!app.getPackageManager().canRequestPackageInstalls()) {
      Core.set("updateStatus", "Allow Algae to install apps, then press Update now again.");
      Core.open(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + app.getPackageName())));
      return;
    }
    busy = true;
    Core.set("updateStatus", "Downloading…");
    new Thread(() -> {
      try {
        byte[] data = get(apk.getString("browser_download_url"));
        if (data.length != apk.getLong("size")) throw new IOException("incomplete");
        String digest = apk.optString("digest");
        if (digest.startsWith("sha256:")) {
          StringBuilder hex = new StringBuilder();
          for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) hex.append(String.format("%02x", b & 255));
          if (!digest.substring(7).equalsIgnoreCase(hex.toString())) throw new IOException("checksum");
        }
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(app.getPackageName());
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
          try (OutputStream out = session.openWrite("algae", 0, data.length)) {
            out.write(data);
            session.fsync(out);
          }
          int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
          session.commit(PendingIntent.getBroadcast(app, id, new Intent(app, InstallReceiver.class), flags).getIntentSender());
        }
        Core.set("updateStatus", "Confirm the install to finish.");
      } catch (Exception e) {
        Core.set("updateStatus", "The update did not download. Try again.");
      }
      busy = false;
    }).start();
  }
}
