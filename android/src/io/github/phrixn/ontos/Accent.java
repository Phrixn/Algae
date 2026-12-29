package io.github.phrixn.ontos;

import android.app.WallpaperColors;
import android.app.WallpaperManager;
import android.content.Context;
import android.graphics.Color;

/** The accent colour follows the wallpaper (Android 8.1 and later tell us its colours). */
final class Accent {
  static void watch(Context app) {
    try {
      WallpaperManager wallpapers = WallpaperManager.getInstance(app);
      wallpapers.addOnColorsChangedListener((colours, which) -> {
        if ((which & WallpaperManager.FLAG_SYSTEM) != 0) use(colours);
      }, Core.main);
      use(wallpapers.getWallpaperColors(WallpaperManager.FLAG_SYSTEM));
    } catch (RuntimeException ignored) { } // some phones refuse: the theme's own colour stays
  }
  // the most colourful of the wallpaper's colours, at a brightness that reads on dark surfaces (as on Windows)
  private static void use(WallpaperColors colours) {
    if (colours == null) return;
    float[] pick = null, hsv = new float[3];
    for (Color c : new Color[] {colours.getPrimaryColor(), colours.getSecondaryColor(), colours.getTertiaryColor()}) {
      if (c == null) continue;
      Color.colorToHSV(c.toArgb(), hsv);
      if (pick == null || hsv[1] * hsv[2] > pick[1] * pick[2]) pick = hsv.clone();
    }
    if (pick == null) return;
    boolean grey = pick[1] < 0.2f;
    float s = grey ? (pick[1] < 0.06f ? 0 : 0.16f) : Math.min(0.95f, Math.max(0.6f, pick[1] + 0.15f));
    Core.set("accent", hsl(pick[0], s, grey ? 0.82f : 0.72f));
  }
  private static String hsl(float h, float s, float l) {
    float a = s * Math.min(l, 1 - l);
    int[] rgb = new int[3];
    int[] start = {0, 8, 4};
    for (int i = 0; i < 3; i++) {
      float k = (start[i] + h / 30) % 12;
      rgb[i] = Math.round(255 * (l - a * Math.max(-1, Math.min(Math.min(k - 3, 9 - k), 1))));
    }
    return String.format("#%02x%02x%02x", rgb[0], rgb[1], rgb[2]);
  }
}
