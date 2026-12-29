// Frosted glass behind other apps: one window of our own kept exactly behind each see-through window.
// It is painted by us with a blurred, tinted copy of the wallpaper (works whatever Windows' own settings are),
// or in "live" mode asks Windows to blur whatever is behind it.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

static class Frost {
  delegate IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l);
  delegate void WinEvent(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time);
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct WNDCLASSEX {
    public int size; public uint style; public WndProc proc; public int clsExtra, wndExtra; public IntPtr instance, icon, cursor, background;
    public string menu; public string name; public IntPtr iconSm;
  }
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public IntPtr w, l; public uint time; public int x, y; }
  [StructLayout(LayoutKind.Sequential)] struct ACCENT { public int state, flags; public uint color; public int animation; }
  [StructLayout(LayoutKind.Sequential)] struct ATTRDATA { public int attr; public IntPtr data; public int size; }
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern ushort RegisterClassEx(ref WNDCLASSEX c);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(int ex, string cls, string title, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr param);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr DefWindowProc(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32")] static extern bool DestroyWindow(IntPtr h);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetMessage(out MSG m, IntPtr h, uint min, uint max);
  [DllImport("user32")] static extern bool TranslateMessage(ref MSG m);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr DispatchMessage(ref MSG m);
  [DllImport("user32")] static extern IntPtr SetTimer(IntPtr h, IntPtr id, uint ms, IntPtr proc);
  [DllImport("user32")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEvent proc, uint pid, uint thread, uint flags);
  [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32")] static extern int SetWindowCompositionAttribute(IntPtr h, ref ATTRDATA d);
  [DllImport("dwmapi")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int s);
  [DllImport("dwmapi", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmRect(IntPtr h, int a, out N.RECT v, int s);
  [DllImport("gdi32")] static extern IntPtr GetStockObject(int i);
  [DllImport("gdi32")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32")] static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
  [DllImport("gdi32")] static extern bool DeleteObject(IntPtr obj);
  [DllImport("gdi32")] static extern int SetStretchBltMode(IntPtr dc, int mode);
  [DllImport("gdi32")] static extern bool StretchBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int sx, int sy, int sw, int sh, uint op);
  [DllImport("user32")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("user32")] static extern bool ValidateRect(IntPtr h, IntPtr rect);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandle(string name);

  class Pane { public IntPtr h; public bool shown; public int corner = -1; public uint tint; public N.RECT at; }

  static readonly object gate = new object();
  static IntPtr[] targets = new IntPtr[0];
  static uint tint = 0x30202020; // AABBGGRR
  static Thread thread;
  static readonly Dictionary<IntPtr, Pane> panes = new Dictionary<IntPtr, Pane>(); // target window -> our blur window
  static bool live, paneLive;
  static byte[] picture; static int pictureVersion; // the live wallpaper's current frame, or null for the Windows wallpaper
  const int SceneW = 960, SceneH = 540;
  static IntPtr sceneDc, sceneBmp; static int builtVersion, looked; static uint builtTint; static DateTime builtFile;
  static readonly WndProc proc = Proc; // kept in fields so they are not garbage collected
  static readonly WinEvent onEvent = OnEvent;
  static bool busy, reported;

  public static void Picture(byte[] png) { lock (gate) { picture = png; pictureVersion++; } }

  public static void Set(ICollection<IntPtr> windows, bool liveBlur, uint color) {
    var list = new IntPtr[windows.Count]; windows.CopyTo(list, 0);
    lock (gate) { targets = list; tint = color; live = liveBlur; }
    if (thread == null && list.Length > 0) { thread = new Thread(Run); thread.IsBackground = true; thread.Start(); }
  }

  static void Run() {
    try {
      try { SetThreadDpiAwarenessContext((IntPtr)(-4)); } catch (EntryPointNotFoundException) { } // real pixels on every monitor
      var c = new WNDCLASSEX(); c.size = Marshal.SizeOf(typeof(WNDCLASSEX)); c.proc = proc; c.instance = GetModuleHandle(null);
      c.background = GetStockObject(4); c.name = "OntosFrost";
      if (RegisterClassEx(ref c) == 0) return;
      foreach (var range in new[] { new uint[] { 3, 3 }, new uint[] { 0x16, 0x17 }, new uint[] { 0x800B, 0x800B } })
        SetWinEventHook(range[0], range[1], IntPtr.Zero, onEvent, 0, 0, 2); // front window, minimise, move
      SetTimer(IntPtr.Zero, IntPtr.Zero, 120, IntPtr.Zero); // moves arrive as events; this only catches what they miss
      MSG m;
      while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) {
        if (m.message == 0x113 && m.hwnd == IntPtr.Zero) Sync();
        TranslateMessage(ref m); DispatchMessage(ref m);
      }
    } catch (Exception ex) { Program.Emit("log", "frost: " + ex.Message); }
  }

  static IntPtr Proc(IntPtr h, uint m, IntPtr w, IntPtr l) {
    if (!paneLive) {
      if (m == 0x14) return (IntPtr)1; // no erasing: we cover every pixel
      if (m == 0xF) { Paint(h); ValidateRect(h, IntPtr.Zero); return IntPtr.Zero; }
    }
    return DefWindowProc(h, m, w, l);
  }

  // copy the part of the blurred scene that lies where this window is
  static void Paint(IntPtr h) {
    if (sceneDc == IntPtr.Zero) return;
    N.RECT r; if (!N.GetWindowRect(h, out r)) return;
    var mi = new N.MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi);
    if (!N.GetMonitorInfo(N.MonitorFromWindow(h, 2), ref mi)) return;
    int mw = mi.monitor.R - mi.monitor.L, mh = mi.monitor.B - mi.monitor.T;
    int l = Math.Max(r.L, mi.monitor.L), t = Math.Max(r.T, mi.monitor.T), rr = Math.Min(r.R, mi.monitor.R), b = Math.Min(r.B, mi.monitor.B);
    if (mw <= 0 || mh <= 0 || rr <= l || b <= t) return;
    int sx = (l - mi.monitor.L) * SceneW / mw, sy = (t - mi.monitor.T) * SceneH / mh;
    var dc = GetDC(h);
    SetStretchBltMode(dc, 3);
    StretchBlt(dc, l - r.L, t - r.T, rr - l, b - t, sceneDc, sx, sy, Math.Max(1, (rr - l) * SceneW / mw), Math.Max(1, (b - t) * SceneH / mh), 0x00CC0020);
    ReleaseDC(h, dc);
  }

  // rebuild the scene when the picture, the wallpaper file or the tint changed
  static bool Scene(uint color) {
    byte[] png; int version; lock (gate) { png = picture; version = pictureVersion; }
    var file = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"Microsoft\Windows\Themes\TranscodedWallpaper");
    var stamp = builtFile;
    if (png != null) stamp = DateTime.MinValue;
    else if (sceneDc == IntPtr.Zero || version != builtVersion || Environment.TickCount - looked > 1000) {
      looked = Environment.TickCount; stamp = File.Exists(file) ? File.GetLastWriteTimeUtc(file) : DateTime.MinValue;
    }
    if (sceneDc != IntPtr.Zero && version == builtVersion && color == builtTint && stamp == builtFile) return false;
    builtVersion = version; builtTint = color; builtFile = stamp;
    using (var small = new Bitmap(128, 72, PixelFormat.Format32bppArgb))
    using (var big = new Bitmap(SceneW, SceneH, PixelFormat.Format32bppRgb)) {
      using (var g = Graphics.FromImage(small)) {
        g.Clear(Color.FromArgb(58, 62, 86));
        g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        try {
          using (var data = new MemoryStream(png ?? File.ReadAllBytes(file)))
          using (var img = Image.FromStream(data)) {
            float scale = Math.Max(128f / img.Width, 72f / img.Height), w = img.Width * scale, hgt = img.Height * scale; // fill, like Windows
            g.DrawImage(img, (128 - w) / 2, (72 - hgt) / 2, w, hgt);
          }
        } catch (IOException) { } catch (ArgumentException) { }
      }
      Soften(small);
      using (var g = Graphics.FromImage(big))
      using (var wrap = new ImageAttributes())
      using (var wash = new SolidBrush(Color.FromArgb((int)(color >> 24), (int)(color & 255), (int)((color >> 8) & 255), (int)((color >> 16) & 255)))) {
        g.InterpolationMode = InterpolationMode.HighQualityBicubic; wrap.SetWrapMode(WrapMode.TileFlipXY);
        g.DrawImage(small, new Rectangle(0, 0, SceneW, SceneH), 0, 0, 128, 72, GraphicsUnit.Pixel, wrap);
        g.FillRectangle(wash, 0, 0, SceneW, SceneH);
      }
      Grain(big);
      if (sceneDc == IntPtr.Zero) sceneDc = CreateCompatibleDC(IntPtr.Zero);
      var next = big.GetHbitmap();
      SelectObject(sceneDc, next);
      if (sceneBmp != IntPtr.Zero) DeleteObject(sceneBmp);
      sceneBmp = next;
    }
    return true;
  }

  static void Soften(Bitmap bmp) {
    int w = bmp.Width, h = bmp.Height; var all = new Rectangle(0, 0, w, h);
    var data = bmp.LockBits(all, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
    var px = new byte[w * h * 4]; Marshal.Copy(data.Scan0, px, 0, px.Length);
    for (int pass = 0; pass < 3; pass++) {
      var from = (byte[])px.Clone();
      for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) for (int c = 0; c < 3; c++) {
        int sum = 0;
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++)
          sum += from[(Math.Max(0, Math.Min(h - 1, y + dy)) * w + Math.Max(0, Math.Min(w - 1, x + dx))) * 4 + c];
        px[(y * w + x) * 4 + c] = (byte)(sum / 9);
      }
    }
    Marshal.Copy(px, 0, data.Scan0, px.Length); bmp.UnlockBits(data);
  }

  // the fine speckle that makes it read as frosted glass and not just out of focus
  static void Grain(Bitmap bmp) {
    var data = bmp.LockBits(new Rectangle(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadWrite, PixelFormat.Format32bppRgb);
    var px = new byte[bmp.Width * bmp.Height * 4]; Marshal.Copy(data.Scan0, px, 0, px.Length);
    var random = new Random(7);
    for (int i = 0; i < px.Length; i += 4) {
      int d = random.Next(-9, 10);
      for (int c = 0; c < 3; c++) px[i + c] = (byte)Math.Max(0, Math.Min(255, px[i + c] + d));
    }
    Marshal.Copy(px, 0, data.Scan0, px.Length); bmp.UnlockBits(data);
  }

  static void OnEvent(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint t, uint time) {
    if (ev == 0x800B && (obj != 0 || !panes.ContainsKey(h))) return;
    Sync();
  }

  static void Sync() {
    if (busy) return;
    busy = true;
    try {
      IntPtr[] want; uint color; bool liveNow; lock (gate) { want = targets; color = tint; liveNow = live; }
      if (liveNow != paneLive) { // the two kinds of window are set up differently: start over
        foreach (var p in panes.Values) DestroyWindow(p.h);
        panes.Clear(); paneLive = liveNow;
      }
      bool repaint = false;
      if (!paneLive && want.Length > 0) try { repaint = Scene(color); } catch (Exception ex) { Program.Emit("log", "frost: " + ex.Message); }
      foreach (var t in new List<IntPtr>(panes.Keys))
        if (Array.IndexOf(want, t) < 0 || !N.IsWindow(t)) { DestroyWindow(panes[t].h); panes.Remove(t); }
      foreach (var t in want) {
        if (!N.IsWindow(t)) continue;
        Pane p;
        if (!panes.TryGetValue(t, out p)) { p = Create(); if (p == null) continue; panes[t] = p; }
        int cloaked; if (N.DwmGetWindowAttribute(t, 14, out cloaked, 4) != 0) cloaked = 0;
        if (!N.IsWindowVisible(t) || N.IsIconic(t) || cloaked != 0) {
          if (p.shown) { N.ShowWindow(p.h, 0); p.shown = false; }
          continue;
        }
        N.RECT r; if (DwmRect(t, 9, out r, Marshal.SizeOf(typeof(N.RECT))) != 0) N.GetWindowRect(t, out r); // the frame you can see
        int corner = N.IsZoomed(t) ? 1 : 2; // square when maximised, rounded otherwise
        if (corner != p.corner) { p.corner = corner; DwmSetWindowAttribute(p.h, 33, ref corner, 4); }
        if (paneLive && color != p.tint) { p.tint = color; Blur(p.h, color); }
        bool moved = !p.shown || r.L != p.at.L || r.T != p.at.T || r.R != p.at.R || r.B != p.at.B;
        var below = N.GetWindow(t, 2);
        while (below != IntPtr.Zero && below != p.h && !N.IsWindowVisible(below)) below = N.GetWindow(below, 2);
        if (moved || below != p.h) {
          // no activate, show, and put it directly under the app
          N.SetWindowPos(p.h, t, r.L, r.T, r.R - r.L, r.B - r.T, 0x250);
          p.at = r; p.shown = true;
        }
        if (!paneLive && (moved || repaint)) Paint(p.h);
        if (!reported) { reported = true; Program.Emit("log", "frost: first blur layer placed, " + (paneLive ? "live" : sceneDc == IntPtr.Zero ? "drawn, but no picture" : "drawn")); }
      }
    } finally { busy = false; }
  }

  static Pane Create() {
    // tool window (not in Alt+Tab or the taskbar), never takes focus
    var h = CreateWindowEx(0x08000080, "OntosFrost", "", 0x80000000, 0, 0, 1, 1, IntPtr.Zero, IntPtr.Zero, GetModuleHandle(null), IntPtr.Zero);
    if (h == IntPtr.Zero) return null;
    int on = 1; DwmSetWindowAttribute(h, 3, ref on, 4);                    // no open and close animations
    int none = unchecked((int)0xFFFFFFFE); DwmSetWindowAttribute(h, 34, ref none, 4); // no border line
    return new Pane { h = h };
  }

  static void Blur(IntPtr h, uint color) {
    var a = new ACCENT { state = 4, flags = 2, color = color }; // acrylic blur behind
    var mem = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(ACCENT)));
    try {
      Marshal.StructureToPtr(a, mem, false);
      var d = new ATTRDATA { attr = 19, data = mem, size = Marshal.SizeOf(typeof(ACCENT)) };
      SetWindowCompositionAttribute(h, ref d);
    } finally { Marshal.FreeHGlobal(mem); }
  }
}
