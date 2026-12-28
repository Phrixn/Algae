package io.github.phrixn.ontos;

import android.content.SharedPreferences;
import android.graphics.*;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.service.wallpaper.WallpaperService;
import android.view.SurfaceHolder;
import org.json.JSONObject;
import java.io.InputStream;
import java.util.Random;

/** The same three animated scenes as the Windows app, or your own video or picture. */
public class Wallpaper extends WallpaperService {
  @Override public Engine onCreateEngine() {
    Core.init(this);
    return new Scene();
  }

  private class Scene extends Engine implements SharedPreferences.OnSharedPreferenceChangeListener {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float[][] seeds = new float[500][4];
    private String kind = "embers";
    private MediaPlayer video;
    private Bitmap picture;
    private boolean visible;
    private float t;
    private int width, height;
    private final Runnable frame = this::draw;

    @Override public void onCreate(SurfaceHolder holder) {
      super.onCreate(holder);
      Random r = new Random(3);
      for (float[] s : seeds) { s[0] = r.nextFloat(); s[1] = r.nextFloat(); s[2] = 0.25f + r.nextFloat() * 0.75f; s[3] = r.nextFloat() * 7; }
      Core.prefs().registerOnSharedPreferenceChangeListener(this);
    }
    @Override public void onSharedPreferenceChanged(SharedPreferences p, String key) { if ("settings".equals(key) || "file".equals(key)) load(); }
    @Override public void onSurfaceChanged(SurfaceHolder h, int format, int w, int ht) { width = w; height = ht; load(); }
    @Override public void onSurfaceDestroyed(SurfaceHolder h) { stop(); width = 0; }
    @Override public void onDestroy() { Core.prefs().unregisterOnSharedPreferenceChangeListener(this); stop(); super.onDestroy(); }
    @Override public void onVisibilityChanged(boolean v) {
      visible = v;
      handler.removeCallbacks(frame);
      if (video != null) { if (v) video.start(); else video.pause(); }
      else if (v) draw();
    }

    private void stop() {
      handler.removeCallbacks(frame);
      if (video != null) { video.release(); video = null; }
      picture = null;
    }
    private void load() {
      if (width == 0) return;
      String wanted = "embers";
      try { wanted = new JSONObject(Core.prefs().getString("settings", "{}")).optString("wallpaper", "embers"); } catch (Exception ignored) { }
      stop();
      kind = wanted;
      if ("file".equals(kind)) {
        try {
          Uri uri = Uri.parse(Core.prefs().getString("file", ""));
          if (Core.prefs().getBoolean("video", false)) {
            video = new MediaPlayer();
            video.setDataSource(Wallpaper.this, uri);
            video.setSurface(getSurfaceHolder().getSurface());
            video.setLooping(true);
            video.setVolume(0, 0);
            video.setOnPreparedListener(m -> {
              m.setVideoScalingMode(MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING);
              if (visible || isPreview()) m.start();
            });
            video.prepareAsync();
            return;
          }
          BitmapFactory.Options o = new BitmapFactory.Options();
          o.inJustDecodeBounds = true;
          try (InputStream in = getContentResolver().openInputStream(uri)) { BitmapFactory.decodeStream(in, null, o); }
          o.inSampleSize = 1;
          while (o.outWidth / (o.inSampleSize * 2) >= width && o.outHeight / (o.inSampleSize * 2) >= height) o.inSampleSize *= 2;
          o.inJustDecodeBounds = false;
          try (InputStream in = getContentResolver().openInputStream(uri)) { picture = BitmapFactory.decodeStream(in, null, o); }
        } catch (Exception e) {
          if (video != null) { video.release(); video = null; }
          kind = "embers";
        }
      }
      draw();
    }

    private void draw() {
      handler.removeCallbacks(frame);
      if (width == 0 || video != null) return;
      SurfaceHolder holder = getSurfaceHolder();
      Canvas c = null;
      try {
        c = holder.lockCanvas();
        if (c == null) return;
        if (picture != null) {
          float scale = Math.max((float) width / picture.getWidth(), (float) height / picture.getHeight());
          float w = picture.getWidth() * scale, h = picture.getHeight() * scale;
          c.drawBitmap(picture, null, new RectF((width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2), paint);
        } else if ("horizon".equals(kind)) horizon(c);
        else if ("tide".equals(kind)) tide(c);
        else embers(c);
      } finally {
        if (c != null) holder.unlockCanvasAndPost(c);
      }
      t += 0.033f;
      if (visible && picture == null) handler.postDelayed(frame, 33);
    }

    private void sky(Canvas c, int[] colors, float[] stops) {
      paint.setShader(new LinearGradient(0, 0, 0, height, colors, stops, Shader.TileMode.CLAMP));
      c.drawRect(0, 0, width, height, paint);
      paint.setShader(null);
    }
    private void embers(Canvas c) {
      sky(c, new int[] {0xff061b21, 0xff0a2a30, 0xff04090c}, new float[] {0, 0.6f, 1});
      for (int i = 0; i < 300; i++) {
        float[] p = seeds[i];
        float x = (float) ((p[0] + t * 0.008f * p[2] + Math.sin(t * 0.6f + p[3]) * 0.008f + 1) % 1) * width;
        float y = ((p[1] + t * 0.012f * p[2]) % 1) * height;
        float size = Math.max(width, height) * 0.009f * p[2] * (0.5f + y / height);
        paint.setColor(p[3] > 5 ? 0xffff5a4d : 0xffc4122b);
        paint.setAlpha((int) (255 * (0.25f + 0.7f * p[2] * (y / height))));
        c.save();
        c.rotate((float) Math.toDegrees(p[3] + t * p[2]), x, y);
        c.drawOval(x - size, y - size * 0.55f, x + size, y + size * 0.55f, paint);
        c.restore();
      }
      paint.setAlpha(255);
    }
    private void horizon(Canvas c) {
      c.drawColor(0xff02030a);
      paint.setColor(0xffcfe4ff);
      for (float[] p : seeds) {
        paint.setAlpha((int) (255 * (0.3f + 0.7f * Math.abs(Math.sin(t * p[2] + p[3])))));
        c.drawRect(p[0] * width, p[1] * height, p[0] * width + p[2] * 3, p[1] * height + p[2] * 3, paint);
      }
      float cx = width * 0.55f, cy = height * 0.46f, r = Math.min(width, height) * 0.24f;
      c.save();
      c.rotate(-16, cx, cy);
      paint.setStyle(Paint.Style.STROKE);
      paint.setStrokeWidth(r * 0.05f);
      for (int i = 0; i < 46; i++) {
        float rx = r * (1.15f + i * 0.033f), ry = r * (0.22f + i * 0.008f);
        paint.setColor(Color.HSVToColor(40, new float[] {205 + (i % 9) * 4, 0.8f - (i % 5) * 0.12f, 1}));
        c.drawArc(cx - rx, cy - ry, cx + rx, cy + ry, (float) Math.toDegrees(t * (0.5f - i * 0.006f) + i), 240, false, paint);
      }
      paint.setStyle(Paint.Style.FILL);
      c.restore();
      paint.setColor(0xff000000);
      c.drawCircle(cx, cy, r * 0.8f, paint);
    }
    private void tide(Canvas c) {
      sky(c, new int[] {0xffe9edf0, 0xffc7d0d8, 0xff8d9ba8}, new float[] {0, 0.62f, 1});
      paint.setColor(0xffe2574c);
      c.drawCircle(width * 0.7f, height * 0.3f, Math.min(width, height) * 0.09f, paint);
      paint.setStyle(Paint.Style.STROKE);
      paint.setStrokeWidth(3);
      Path path = new Path();
      for (int i = 0; i < 16; i++) {
        float y = height * (0.64f + i * 0.024f);
        paint.setColor(Color.argb((int) (255 * (0.55f - i * 0.025f)), 255, 255, 255));
        path.reset();
        path.moveTo(0, y);
        for (int x = 0; x <= width + 18; x += 18) path.lineTo(x, y + (float) Math.sin(x / (110f + i * 16) + t * (0.7f + i * 0.05f) + i) * (3 + i));
        c.drawPath(path, paint);
      }
      paint.setStyle(Paint.Style.FILL);
    }
  }
}
