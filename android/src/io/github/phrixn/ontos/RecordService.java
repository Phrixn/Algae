package io.github.phrixn.ontos;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import org.json.*;
import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Records the screen to Movies/algae until stopped from the island or the notification. */
public class RecordService extends Service {
  static RecordService live;
  private MediaProjection projection;
  private MediaRecorder recorder;
  private VirtualDisplay display;
  private ParcelFileDescriptor file;
  private Uri saved;
  private File plain;
  private boolean started;

  @Override public IBinder onBind(Intent intent) { return null; }

  @SuppressWarnings("deprecation")
  @Override public int onStartCommand(Intent intent, int flags, int id) {
    Core.init(this);
    if (intent == null || "stop".equals(intent.getAction())) { finish(); return START_NOT_STICKY; }
    if (projection != null) return START_NOT_STICKY;
    live = this;
    boolean mic = Core.settings().optBoolean("recordMic") && checkSelfPermission("android.permission.RECORD_AUDIO") == 0;

    NotificationManager notes = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    notes.createNotificationChannel(new NotificationChannel("recording", "Screen recording", NotificationManager.IMPORTANCE_LOW));
    PendingIntent stop = PendingIntent.getService(this, 2, new Intent(this, RecordService.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
    Notification note = new Notification.Builder(this, "recording").setSmallIcon(android.R.drawable.presence_video_online)
      .setContentTitle("Recording the screen").setContentText("Tap to stop.").setContentIntent(stop).setOngoing(true).build();
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
        try {
          startForeground(2, note, mic && Build.VERSION.SDK_INT >= 30 ? type | ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : type);
        } catch (SecurityException e) { // the microphone was refused: record without it
          mic = false;
          startForeground(2, note, type);
        }
      } else startForeground(2, note);

      MediaProjectionManager screens = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
      projection = screens.getMediaProjection(intent.getIntExtra("code", 0), (Intent) intent.getParcelableExtra("data"));
      projection.registerCallback(new MediaProjection.Callback() {
        @Override public void onStop() { finish(); }
      }, Core.main);

      DisplayMetrics screen = new DisplayMetrics();
      ((WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(screen);
      // a small phone records at 720p, which it can keep up with
      boolean lite = Core.lite();
      float scale = Math.min(1f, (lite ? 720f : 1080f) / Math.min(screen.widthPixels, screen.heightPixels));
      int w = (int) (screen.widthPixels * scale) & ~15, h = (int) (screen.heightPixels * scale) & ~15;

      String name = "algae-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date()) + ".mp4";
      recorder = new MediaRecorder();
      if (mic) recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
      recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
      recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
        v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        v.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/algae");
        v.put(MediaStore.Video.Media.IS_PENDING, 1);
        saved = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
        file = getContentResolver().openFileDescriptor(saved, "rw");
        recorder.setOutputFile(file.getFileDescriptor());
      } else {
        plain = new File(getExternalFilesDir(Environment.DIRECTORY_MOVIES), name);
        recorder.setOutputFile(plain.getAbsolutePath());
      }
      recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
      if (mic) {
        recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
        recorder.setAudioSamplingRate(44100);
        recorder.setAudioEncodingBitRate(128000);
      }
      recorder.setVideoSize(w, h);
      recorder.setVideoFrameRate(30);
      recorder.setVideoEncodingBitRate(lite ? 5_000_000 : 8_000_000);
      recorder.prepare();
      display = projection.createVirtualDisplay("algae", w, h, screen.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
        recorder.getSurface(), null, null);
      recorder.start();
      started = true;
      Core.set("recording", System.currentTimeMillis());
    } catch (Exception e) {
      say("Recording failed", "This phone would not start the recorder.");
      finish();
    }
    return START_NOT_STICKY;
  }

  void finish() {
    if (live != this) { stopSelf(); return; }
    live = null;
    boolean good = false;
    if (recorder != null) {
      if (started) try { recorder.stop(); good = true; } catch (RuntimeException ignored) { } // stopped before the first frame
      recorder.release();
      recorder = null;
    }
    if (display != null) display.release();
    if (projection != null) projection.stop();
    try { if (file != null) file.close(); } catch (java.io.IOException ignored) { }
    if (saved != null) {
      if (good) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.IS_PENDING, 0);
        getContentResolver().update(saved, v, null, null);
      } else getContentResolver().delete(saved, null, null);
    }
    if (plain != null && !good) plain.delete();
    Core.set("recording", 0);
    if (good) say("Recording saved", plain == null ? "In Movies/algae." : plain.getAbsolutePath());
    stopForeground(true);
    stopSelf();
  }
  private void say(String title, String body) {
    try { Core.send("toast", new JSONObject().put("title", title).put("body", body)); } catch (JSONException ignored) { }
  }
  @Override public void onDestroy() {
    if (live == this) finish();
    super.onDestroy();
  }
}
