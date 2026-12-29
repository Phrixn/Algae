package io.github.phrixn.ontos;

import android.app.WallpaperColors;
import android.content.SharedPreferences;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import android.graphics.*;
import android.media.MediaPlayer;
import android.net.Uri;
import android.opengl.*;
import android.service.wallpaper.WallpaperService;
import android.view.SurfaceHolder;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/** Your own video or picture as the live wallpaper. */
public class Wallpaper extends WallpaperService {
  @Override public Engine onCreateEngine() {
    Core.init(this);
    return new Scene();
  }

  private class Scene extends Engine implements SharedPreferences.OnSharedPreferenceChangeListener {
    private MediaPlayer video;
    private Bitmap picture;
    private boolean visible;
    private int width, height;
    private WallpaperColors colours; // told to Android, so the accent (and the phone's own theme) can follow
    @Override public WallpaperColors onComputeColors() { return colours; }
    private void describe(Bitmap frame) {
      if (Build.VERSION.SDK_INT < 27 || frame == null) return;
      colours = WallpaperColors.fromBitmap(Bitmap.createScaledBitmap(frame, 64, 64, true));
      notifyColorsChanged();
    }
    // a video's colours come from a frame near its start, read away from the main thread
    private void describeVideo(Uri uri) {
      if (Build.VERSION.SDK_INT < 27) return;
      new Thread(() -> {
        MediaMetadataRetriever reader = new MediaMetadataRetriever();
        try {
          reader.setDataSource(Wallpaper.this, uri);
          Bitmap frame = reader.getFrameAtTime(1_000_000);
          Core.main.post(() -> describe(frame));
        } catch (RuntimeException ignored) {
        } finally {
          try { reader.release(); } catch (Exception ignored) { }
        }
      }).start();
    }

    @Override public void onCreate(SurfaceHolder holder) {
      super.onCreate(holder);
      Core.prefs().registerOnSharedPreferenceChangeListener(this);
    }
    @Override public void onSharedPreferenceChanged(SharedPreferences p, String key) { if ("picked".equals(key)) load(); }
    @Override public void onSurfaceChanged(SurfaceHolder h, int format, int w, int ht) { width = w; height = ht; load(); }
    @Override public void onSurfaceDestroyed(SurfaceHolder h) { stop(); width = 0; }
    @Override public void onDestroy() { Core.prefs().unregisterOnSharedPreferenceChangeListener(this); stop(); super.onDestroy(); }
    @Override public void onVisibilityChanged(boolean v) {
      visible = v;
      if (video != null) { if (v) video.start(); else video.pause(); }
      else if (v) paint();
    }

    private void stop() {
      if (video != null) { video.release(); video = null; }
      picture = null;
    }
    private void load() {
      stop();
      String chosen = Core.prefs().getString("file", "");
      if (width == 0 || chosen.isEmpty()) return;
      Uri uri = Uri.parse(chosen);
      try {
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
          describeVideo(uri);
          return;
        }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) { BitmapFactory.decodeStream(in, null, o); }
        o.inSampleSize = 1;
        while (o.outWidth / (o.inSampleSize * 2) >= width && o.outHeight / (o.inSampleSize * 2) >= height
          || Math.max(o.outWidth, o.outHeight) / o.inSampleSize > 4096) o.inSampleSize *= 2;
        o.inJustDecodeBounds = false;
        try (InputStream in = getContentResolver().openInputStream(uri)) { picture = BitmapFactory.decodeStream(in, null, o); }
        paint();
        describe(picture);
      } catch (Exception e) {
        stop();
      }
    }

    // Drawn with OpenGL and then disconnected, so that a video can take over the same surface later.
    private void paint() {
      if (picture == null || width == 0) return;
      EGLDisplay screen = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
      int[] version = new int[2], count = new int[1];
      EGL14.eglInitialize(screen, version, 0, version, 1);
      EGLConfig[] config = new EGLConfig[1];
      EGL14.eglChooseConfig(screen, new int[] {EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_RED_SIZE, 8,
        EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_NONE}, 0, config, 0, 1, count, 0);
      EGLContext context = EGL14.eglCreateContext(screen, config[0], EGL14.EGL_NO_CONTEXT,
        new int[] {EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE}, 0);
      EGLSurface target = EGL14.eglCreateWindowSurface(screen, config[0], getSurfaceHolder().getSurface(), new int[] {EGL14.EGL_NONE}, 0);
      if (target != EGL14.EGL_NO_SURFACE && EGL14.eglMakeCurrent(screen, target, target, context)) {
        int program = GLES20.glCreateProgram();
        GLES20.glAttachShader(program, shader(GLES20.GL_VERTEX_SHADER,
          "attribute vec2 p; varying vec2 t; void main() { t = vec2((p.x + 1.0) / 2.0, (1.0 - p.y) / 2.0); gl_Position = vec4(p, 0.0, 1.0); }"));
        GLES20.glAttachShader(program, shader(GLES20.GL_FRAGMENT_SHADER,
          "precision mediump float; varying vec2 t; uniform sampler2D s; void main() { gl_FragColor = texture2D(s, t); }"));
        GLES20.glLinkProgram(program);
        GLES20.glUseProgram(program);
        int[] texture = new int[1];
        GLES20.glGenTextures(1, texture, 0);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture[0]);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, picture, 0);
        FloatBuffer corners = ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer();
        corners.put(new float[] {-1, -1, 1, -1, -1, 1, 1, 1}).position(0);
        int p = GLES20.glGetAttribLocation(program, "p");
        GLES20.glEnableVertexAttribArray(p);
        GLES20.glVertexAttribPointer(p, 2, GLES20.GL_FLOAT, false, 0, corners);
        // fill the screen, cropping whatever does not fit
        float scale = Math.max((float) width / picture.getWidth(), (float) height / picture.getHeight());
        int w = Math.round(picture.getWidth() * scale), h = Math.round(picture.getHeight() * scale);
        GLES20.glViewport((width - w) / 2, (height - h) / 2, w, h);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        EGL14.eglSwapBuffers(screen, target);
        EGL14.eglMakeCurrent(screen, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
      }
      if (target != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(screen, target);
      EGL14.eglDestroyContext(screen, context);
    }
    private int shader(int type, String source) {
      int s = GLES20.glCreateShader(type);
      GLES20.glShaderSource(s, source);
      GLES20.glCompileShader(s);
      return s;
    }
  }
}
