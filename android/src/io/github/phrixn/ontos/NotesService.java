package io.github.phrixn.ontos;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.session.*;
import android.os.SystemClock;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.*;
import java.util.List;

/** Mirrors notifications into the island and controls whatever is playing. */
public class NotesService extends NotificationListenerService {
  private static NotesService live;
  private MediaSessionManager sessions;
  private MediaController player;
  private final MediaController.Callback watch = new MediaController.Callback() {
    @Override public void onMetadataChanged(MediaMetadata m) { publishMedia(); }
    @Override public void onPlaybackStateChanged(PlaybackState s) { publishMedia(); }
    @Override public void onSessionDestroyed() { pick(active()); }
  };
  private final MediaSessionManager.OnActiveSessionsChangedListener changed = this::pick;

  @Override public void onListenerConnected() {
    Core.init(this);
    live = this;
    sessions = (MediaSessionManager) getSystemService(MEDIA_SESSION_SERVICE);
    ComponentName me = new ComponentName(this, NotesService.class);
    sessions.addOnActiveSessionsChangedListener(changed, me, Core.main);
    pick(active());
    publishNotes();
  }
  @Override public void onListenerDisconnected() {
    if (sessions != null) sessions.removeOnActiveSessionsChangedListener(changed);
    live = null;
  }
  private List<MediaController> active() {
    try { return sessions.getActiveSessions(new ComponentName(this, NotesService.class)); }
    catch (SecurityException e) { return java.util.Collections.emptyList(); }
  }
  // the one that is playing, else the most recent
  private void pick(List<MediaController> all) {
    MediaController best = all == null || all.isEmpty() ? null : all.get(0);
    if (all != null) for (MediaController c : all) if (playing(c)) { best = c; break; }
    if (player != null) player.unregisterCallback(watch);
    player = best;
    if (player != null) player.registerCallback(watch, Core.main);
    publishMedia();
  }
  private static boolean playing(MediaController c) {
    return c.getPlaybackState() != null && c.getPlaybackState().getState() == PlaybackState.STATE_PLAYING;
  }
  private void publishMedia() {
    MediaMetadata m = player == null ? null : player.getMetadata();
    if (m == null) { Core.set("media", null); return; }
    try {
      Bitmap art = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
      if (art == null) art = m.getBitmap(MediaMetadata.METADATA_KEY_ART);
      PlaybackState s = player.getPlaybackState();
      double position = 0;
      if (s != null) position = (s.getPosition() + (playing(player) ? (SystemClock.elapsedRealtime() - s.getLastPositionUpdateTime()) * s.getPlaybackSpeed() : 0)) / 1000.0;
      Core.set("media", new JSONObject()
        .put("title", text(m.getText(MediaMetadata.METADATA_KEY_TITLE)))
        .put("artist", text(m.getText(MediaMetadata.METADATA_KEY_ARTIST)))
        .put("playing", playing(player)).put("position", Math.max(0, position))
        .put("duration", Math.max(0, m.getLong(MediaMetadata.METADATA_KEY_DURATION) / 1000.0))
        .put("art", art == null ? "" : Core.dataUrl(Bitmap.createScaledBitmap(art, 160, 160, true), Bitmap.CompressFormat.JPEG)));
    } catch (JSONException ignored) { }
  }
  private static String text(CharSequence c) { return c == null ? "" : c.toString(); }

  static void media(String cmd, double value) {
    if (live == null || live.player == null) return;
    MediaController.TransportControls t = live.player.getTransportControls();
    if ("playpause".equals(cmd)) { if (playing(live.player)) t.pause(); else t.play(); }
    else if ("next".equals(cmd)) t.skipToNext();
    else if ("prev".equals(cmd)) t.skipToPrevious();
    else if ("seek".equals(cmd)) t.seekTo((long) (value * 1000));
  }

  private JSONObject describe(StatusBarNotification n) {
    Notification x = n.getNotification();
    if (n.getPackageName().equals(getPackageName()) || n.isOngoing() || (x.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return null;
    String title = text(x.extras.getCharSequence(Notification.EXTRA_TITLE)), body = text(x.extras.getCharSequence(Notification.EXTRA_TEXT));
    if (title.isEmpty() && body.isEmpty()) return null;
    String from = n.getPackageName();
    try { from = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(from, 0)).toString(); } catch (Exception ignored) { }
    try { return new JSONObject().put("key", n.getKey()).put("app", from).put("title", title).put("body", body).put("time", n.getPostTime()); }
    catch (JSONException e) { return null; }
  }
  private void publishNotes() {
    JSONArray list = new JSONArray();
    try {
      StatusBarNotification[] all = getActiveNotifications();
      if (all != null) for (int i = all.length - 1; i >= 0 && list.length() < 30; i--) {
        JSONObject d = describe(all[i]);
        if (d != null) list.put(d);
      }
    } catch (SecurityException ignored) { }
    Core.set("notifications", list);
  }
  @Override public void onNotificationPosted(StatusBarNotification n) {
    Core.init(this);
    publishNotes();
    JSONObject d = describe(n);
    if (d != null && n.getNotification().fullScreenIntent == null && Core.settings().optBoolean("noteToasts")
      && (n.getNotification().flags & Notification.FLAG_ONLY_ALERT_ONCE) == 0) Core.send("toast", d);
  }
  @Override public void onNotificationRemoved(StatusBarNotification n) { publishNotes(); }

  static void dismiss(String key) {
    if (live == null) return;
    if (key.isEmpty()) live.cancelAllNotifications(); else live.cancelNotification(key);
  }
  static void open(String key) {
    if (live == null) return;
    for (StatusBarNotification n : live.getActiveNotifications(new String[] {key})) {
      PendingIntent p = n.getNotification().contentIntent;
      if (p != null) try { p.send(); } catch (PendingIntent.CanceledException ignored) { }
    }
  }
}
