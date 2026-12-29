// Ontos native helper: JSON lines on stdin/stdout. Built for .NET Framework 4.x (ships with Windows 11).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Management;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32;

static class N {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct APPBARDATA { public int cbSize; public IntPtr hWnd; public uint msg; public uint edge; public RECT rc; public IntPtr lParam; }
  [StructLayout(LayoutKind.Sequential)] public class MEMSTAT { public uint len = 64; public uint load; public ulong totalPhys, availPhys, a, b, c, d, e; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT monitor, work; public uint flags; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct WINDOWPLACEMENT { public int length, flags, showCmd; public POINT min, max; public RECT normal; }
  [DllImport("user32")] public static extern bool GetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT p);
  [DllImport("user32")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32")] public static extern bool AttachThreadInput(uint from, uint to, bool attach);
  [DllImport("user32")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32")] public static extern void SwitchToThisWindow(IntPtr h, bool altTab);
  [DllImport("kernel32")] public static extern uint GetCurrentThreadId();
  [DllImport("user32")] public static extern short GetAsyncKeyState(int key);
  [DllImport("user32")] public static extern IntPtr GetAncestor(IntPtr h, uint f); // GetParent returns nothing for popup windows
  [DllImport("user32")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32")] public static extern bool RedrawWindow(IntPtr h, IntPtr rect, IntPtr region, uint flags);
  [DllImport("user32")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32")] public static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32")] public static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte a, uint f);
  [DllImport("user32")] public static extern IntPtr SetParent(IntPtr c, IntPtr p);
  [DllImport("user32")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int ht, uint f);
  [DllImport("user32")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32")] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
  [DllImport("user32")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32")] public static extern void keybd_event(byte vk, byte sc, uint f, IntPtr e);
  [DllImport("user32", EntryPoint = "SystemParametersInfo")] public static extern bool SPI(uint a, uint p, ref RECT r, uint f);
  [DllImport("user32", EntryPoint = "SystemParametersInfo", CharSet = CharSet.Unicode)] public static extern bool SetWallpaper(uint a, uint p, string v, uint f);
  [DllImport("user32")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32")] public static extern bool SetProcessDPIAware();
  [DllImport("user32")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("shell32")] public static extern IntPtr SHAppBarMessage(uint m, ref APPBARDATA d);
  [DllImport("dwmapi")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  [DllImport("kernel32")] public static extern bool GlobalMemoryStatusEx([In, Out] MEMSTAT m);
  [DllImport("kernel32")] public static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
  [DllImport("kernel32")] public static extern IntPtr OpenProcess(uint a, bool i, uint pid);
  [DllImport("kernel32")] public static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref int n);
  [DllImport("powrprof")] public static extern uint PowerSetActiveOverlayScheme(Guid g);
  [DllImport("powrprof")] public static extern uint PowerGetEffectiveOverlayScheme(out Guid g);
}

// ---- Core Audio COM (method order matters: it is the vtable) ----
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom { }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IMMDeviceCollection c);
  [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d);
}
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollection { [PreserveSig] int GetCount(out int n); [PreserveSig] int Item(int i, out IMMDevice d); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
  [PreserveSig] int OpenPropertyStore(int mode, out IPropertyStore s);
  [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
}
[StructLayout(LayoutKind.Sequential)] struct PROPERTYKEY { public Guid fmtid; public int pid; }
[StructLayout(LayoutKind.Sequential)] struct PROPVARIANT { public ushort vt, r1, r2, r3; public IntPtr p; public IntPtr p2; }
[Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore {
  [PreserveSig] int GetCount(out int n);
  [PreserveSig] int GetAt(int i, out PROPERTYKEY k);
  [PreserveSig] int GetValue(ref PROPERTYKEY k, out PROPVARIANT v);
}
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  [PreserveSig] int RegisterControlChangeNotify(IntPtr n);
  [PreserveSig] int UnregisterControlChangeNotify(IntPtr n);
  [PreserveSig] int GetChannelCount(out int n);
  [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid ctx);
  [PreserveSig] int SetMasterVolumeLevelScalar(float v, ref Guid ctx);
  [PreserveSig] int GetMasterVolumeLevel(out float db);
  [PreserveSig] int GetMasterVolumeLevelScalar(out float v);
  [PreserveSig] int SetChannelVolumeLevel(int c, float db, ref Guid ctx);
  [PreserveSig] int SetChannelVolumeLevelScalar(int c, float v, ref Guid ctx);
  [PreserveSig] int GetChannelVolumeLevel(int c, out float db);
  [PreserveSig] int GetChannelVolumeLevelScalar(int c, out float v);
  [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx);
  [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}
// Undocumented but long-stable interface used to change the default output device.
[ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigCom { }
[Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicyConfig {
  void a(); void b(); void c(); void d(); void e(); void f(); void g(); void h(); void i(); void j();
  [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
}

static class Program {
  static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
  static readonly object OutLock = new object();
  static TextWriter Output = TextWriter.Null;
  static readonly Dictionary<string, string> Icons = new Dictionary<string, string>();
  static bool taskbarHidden; static int savedBarState;
  static readonly Dictionary<IntPtr, N.RECT> walls = new Dictionary<IntPtr, N.RECT>(); // window -> screen area it must cover

  static readonly Dictionary<string, string> lastSent = new Dictionary<string, string>();
  internal static void Emit(string type, object data) {
    var o = new Dictionary<string, object> { { "type", type }, { "data", data } };
    lock (OutLock) {
      try {
        var line = Json.Serialize(o);
        // these are polled: say nothing when nothing changed
        if (type == "audio" || type == "foreground" || type == "windows") { string was; if (lastSent.TryGetValue(type, out was) && was == line) return; lastSent[type] = line; }
        Output.WriteLine(line); Output.Flush();
      } catch (IOException) { } // app gone: carry on and restore
    }
  }

  // ---- audio ----
  static IMMDeviceEnumerator Devs() { return (IMMDeviceEnumerator)new MMDeviceEnumeratorCom(); }
  static IAudioEndpointVolume Endpoint(int flow, int role) {
    IMMDevice d; if (Devs().GetDefaultAudioEndpoint(flow, role, out d) != 0) return null;
    var iid = typeof(IAudioEndpointVolume).GUID; object o;
    return d.Activate(ref iid, 23, IntPtr.Zero, out o) == 0 ? (IAudioEndpointVolume)o : null;
  }
  static Dictionary<string, object> Audio() {
    var r = new Dictionary<string, object>();
    float v; bool m;
    var spk = Endpoint(0, 1); if (spk != null) { spk.GetMasterVolumeLevelScalar(out v); spk.GetMute(out m); r["volume"] = (int)Math.Round(v * 100); r["muted"] = m; }
    var mic = Endpoint(1, 2); if (mic != null) { mic.GetMute(out m); r["micMuted"] = m; }
    // walking the registry is the slow part: every couple of seconds is enough for a call timer
    if ((DateTime.UtcNow - micAsked).TotalMilliseconds > 1800) { micAsked = DateTime.UtcNow; micBusy = MicInUse(); }
    r["micInUse"] = micBusy;
    r["device"] = DefaultOutput();
    return r;
  }
  static DateTime micAsked; static bool micBusy;
  static string DefaultOutput() { IMMDevice d; string id = ""; if (Devs().GetDefaultAudioEndpoint(0, 1, out d) == 0) d.GetId(out id); return id; }
  static void SetMic(bool mute) {
    // mute every active capture device so no app can be left live
    IMMDeviceCollection c; if (Devs().EnumAudioEndpoints(1, 1, out c) != 0) return;
    int n; c.GetCount(out n); var g = Guid.Empty;
    for (int i = 0; i < n; i++) {
      IMMDevice d; c.Item(i, out d); var iid = typeof(IAudioEndpointVolume).GUID; object o;
      if (d.Activate(ref iid, 23, IntPtr.Zero, out o) == 0) ((IAudioEndpointVolume)o).SetMute(mute, ref g);
    }
  }
  static bool MicInUse() {
    try {
      using (var root = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone"))
        return root != null && InUse(root, 0);
    } catch { return false; }
  }
  static bool InUse(RegistryKey k, int depth) {
    var stop = k.GetValue("LastUsedTimeStop"); if (stop is long && (long)stop == 0) return true;
    if (depth > 1) return false;
    foreach (var s in k.GetSubKeyNames()) using (var c = k.OpenSubKey(s)) if (c != null && InUse(c, depth + 1)) return true;
    return false;
  }
  static List<object> Outputs() {
    var list = new List<object>(); IMMDeviceCollection c; if (Devs().EnumAudioEndpoints(0, 1, out c) != 0) return list;
    IMMDevice def; string defId = null; if (Devs().GetDefaultAudioEndpoint(0, 1, out def) == 0) def.GetId(out defId);
    int n; c.GetCount(out n);
    var key = new PROPERTYKEY { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
    for (int i = 0; i < n; i++) {
      IMMDevice d; c.Item(i, out d); string id; d.GetId(out id); IPropertyStore s; var name = "Output " + (i + 1);
      if (d.OpenPropertyStore(0, out s) == 0) { PROPVARIANT pv; if (s.GetValue(ref key, out pv) == 0 && pv.vt == 31) name = Marshal.PtrToStringUni(pv.p); }
      list.Add(new { id, name, active = id == defId });
    }
    return list;
  }

  // ---- brightness (laptop panels only) ----
  static int Brightness() {
    try { using (var s = new ManagementObjectSearcher(@"root\wmi", "SELECT CurrentBrightness FROM WmiMonitorBrightness"))
      foreach (ManagementObject o in s.Get()) return Convert.ToInt32(o["CurrentBrightness"]); } catch { }
    return -1;
  }
  static void SetBrightness(int v) {
    try { using (var s = new ManagementObjectSearcher(@"root\wmi", "SELECT * FROM WmiMonitorBrightnessMethods"))
      foreach (ManagementObject o in s.Get()) o.InvokeMethod("WmiSetBrightness", new object[] { (uint)1, (byte)v }); } catch { }
  }

  // ---- windows ----
  static readonly Dictionary<uint, string> exes = new Dictionary<uint, string>(); static DateTime exesFrom = DateTime.UtcNow;
  static string ExeOf(IntPtr h, out uint pid) {
    N.GetWindowThreadProcessId(h, out pid);
    // process ids get reused, so the list is only trusted for a little while
    if ((DateTime.UtcNow - exesFrom).TotalSeconds > 20) { exes.Clear(); exesFrom = DateTime.UtcNow; }
    string known; if (exes.TryGetValue(pid, out known)) return known;
    var p = N.OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return "";
    var sb = new StringBuilder(1024); int len = 1024; var ok = N.QueryFullProcessImageName(p, 0, sb, ref len); N.CloseHandle(p);
    var path = ok ? sb.ToString() : ""; if (ok) exes[pid] = path;
    return path;
  }
  static string IconOf(string exe) {
    string v; if (Icons.TryGetValue(exe, out v)) return v;
    v = "";
    try { using (var ic = Icon.ExtractAssociatedIcon(exe)) using (var bmp = ic.ToBitmap()) using (var ms = new MemoryStream()) { bmp.Save(ms, ImageFormat.Png); v = "data:image/png;base64," + Convert.ToBase64String(ms.ToArray()); } } catch { }
    Icons[exe] = v; return v;
  }
  static bool AppWindow(IntPtr h, out string title) {
    title = "";
    if (!N.IsWindowVisible(h)) return false;
    int ex = N.GetWindowLong(h, -20);
    if ((ex & 0x80) != 0) return false;                                       // tool window
    if (N.GetWindow(h, 4) != IntPtr.Zero && (ex & 0x40000) == 0) return false; // owned
    int cloaked; if (N.DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
    var t = new StringBuilder(300); N.GetWindowText(h, t, 300); if (t.Length == 0) return false;
    var c = new StringBuilder(100); N.GetClassName(h, c, 100); if (c.ToString() == "Progman") return false;
    title = t.ToString();
    return true;
  }
  static List<object> Windows() {
    var list = new List<object>(); var fg = N.GetForegroundWindow();
    N.EnumWindows((h, l) => {
      string title; if (!AppWindow(h, out title)) return true;
      uint pid; var exe = ExeOf(h, out pid);
      list.Add(new { hwnd = h.ToInt64().ToString(), title, exe, icon = exe == "" ? "" : IconOf(exe), active = h == fg });
      return true;
    }, IntPtr.Zero);
    return list;
  }

  // ---- see-through app windows, used with the glass themes ----
  // Windows offers no way to turn only another program's background into glass, so the whole window
  // is made slightly transparent, with a blurred window of ours behind it (Frost.cs). Every window touched is remembered so it can be made solid again.
  static bool glassOn; static string glassStyle = "frost"; static uint glassTint = 0x30202020; static int glassAlpha = 230; static string[] glassSkip = new string[0];
  static readonly Dictionary<IntPtr, int> glazed = new Dictionary<IntPtr, int>(); // window -> alpha applied
  static string GlassFile() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ontos-glass.state"); }
  static void Solid(IntPtr h) {
    if (!N.IsWindow(h)) return;
    N.SetLayeredWindowAttributes(h, 0, 255, 2);
    N.SetWindowLong(h, -20, N.GetWindowLong(h, -20) & ~0x80000);
    N.RedrawWindow(h, IntPtr.Zero, IntPtr.Zero, 0x485);
  }
  static bool Fullscreen(IntPtr h) {
    if (N.IsZoomed(h)) return false;
    N.RECT r; N.GetWindowRect(h, out r); var mi = new N.MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi);
    N.GetMonitorInfo(N.MonitorFromWindow(h, 2), ref mi);
    return r.L <= mi.monitor.L && r.T <= mi.monitor.T && r.R >= mi.monitor.R && r.B >= mi.monitor.B;
  }
  static void Glaze() {
    if (!glassOn && glazed.Count == 0) return;
    var keep = new Dictionary<IntPtr, bool>(); bool changed = false;
    if (glassOn) N.EnumWindows((h, l) => {
      string title; if (!AppWindow(h, out title)) return true;
      uint pid; var name = Path.GetFileName(ExeOf(h, out pid)).ToLowerInvariant();
      if (name == "" || (name.StartsWith("ontos") && title != "Ontos settings") || Array.IndexOf(glassSkip, name) >= 0 || Fullscreen(h)) return true;
      int ex = N.GetWindowLong(h, -20), had; bool ours = glazed.TryGetValue(h, out had), layered = (ex & 0x80000) != 0;
      if (!ours && layered) return true; // the app manages its own transparency: leave it alone
      keep[h] = true;
      if (ours && layered && had == glassAlpha) return true;
      if (!layered) N.SetWindowLong(h, -20, ex | 0x80000);
      if (!N.SetLayeredWindowAttributes(h, 0, (byte)glassAlpha, 2)) { keep.Remove(h); return true; } // admin windows refuse
      glazed[h] = glassAlpha; changed = true;
      return true;
    }, IntPtr.Zero);
    foreach (var h in new List<IntPtr>(glazed.Keys)) if (!keep.ContainsKey(h)) { Solid(h); glazed.Remove(h); changed = true; }
    if (changed) SaveGlazed();
    Frost.Set(glassOn && glassStyle != "off" ? (ICollection<IntPtr>)glazed.Keys : new List<IntPtr>(), glassStyle == "live" && WindowsCanBlur(), glassTint);
  }
  [StructLayout(LayoutKind.Sequential)] struct POWER { public byte ac, battery, percent, saver; public int life, full; }
  [DllImport("kernel32")] static extern bool GetSystemPowerStatus(out POWER p);
  const string Personalize = @"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
  static bool Transparency() {
    using (var k = Registry.CurrentUser.OpenSubKey(Personalize)) { var v = k == null ? null : k.GetValue("EnableTransparency"); return !(v is int) || (int)v != 0; }
  }
  static bool EnergySaver() { POWER p; return GetSystemPowerStatus(out p) && p.saver == 1; }
  static bool WindowsCanBlur() { return !EnergySaver() && Transparency(); }
  // Windows only blurs its own panels (Quick settings, Start, notifications) with this switched on
  static void TurnOnTransparency() {
    Emit("log", "glass: Windows transparency effects " + (Transparency() ? "already on" : "were off, turning them on") + ", energy saver " + (EnergySaver() ? "on" : "off"));
    if (Transparency()) return;
    using (var k = Registry.CurrentUser.CreateSubKey(Personalize)) k.SetValue("EnableTransparency", 1, RegistryValueKind.DWord);
    var area = Marshal.StringToHGlobalUni("ImmersiveColorSet"); IntPtr result;
    N.SendMessageTimeout((IntPtr)0xFFFF, 0x1A, IntPtr.Zero, area, 2, 200, out result);
    Marshal.FreeHGlobal(area);
  }
  static void SaveGlazed() {
    try {
      var lines = new List<string>();
      foreach (var h in glazed.Keys) { uint pid; N.GetWindowThreadProcessId(h, out pid); lines.Add(h.ToInt64() + " " + pid); }
      if (lines.Count == 0) File.Delete(GlassFile()); else File.WriteAllLines(GlassFile(), lines.ToArray());
    } catch (IOException) { }
  }
  // windows left see-through by a helper that was killed
  static void LoadGlazed() {
    if (!File.Exists(GlassFile())) return;
    foreach (var line in File.ReadAllLines(GlassFile())) {
      var parts = line.Split(' '); long hwnd; uint saved, pid;
      if (parts.Length != 2 || !long.TryParse(parts[0], out hwnd) || !uint.TryParse(parts[1], out saved)) continue;
      var h = new IntPtr(hwnd);
      if (N.IsWindow(h)) { N.GetWindowThreadProcessId(h, out pid); if (pid == saved) glazed[h] = 0; }
    }
  }
  static void Activate(IntPtr h) {
    var front = N.GetForegroundWindow();
    if (h == front && !N.IsIconic(h)) { N.ShowWindow(h, 6); return; }
    if (N.IsIconic(h)) N.ShowWindow(h, 9);
    // Windows only lets whoever has the keyboard change the front window: join that input queue for a moment
    uint pid, other = N.GetWindowThreadProcessId(front, out pid), mine = N.GetCurrentThreadId();
    bool joined = other != 0 && other != mine && N.AttachThreadInput(mine, other, true);
    N.keybd_event(0x12, 0, 0, IntPtr.Zero); N.keybd_event(0x12, 0, 2, IntPtr.Zero);
    N.SetForegroundWindow(h); N.BringWindowToTop(h);
    if (joined) N.AttachThreadInput(mine, other, false);
    if (N.GetForegroundWindow() != h) N.SwitchToThisWindow(h, true);
    if (N.GetForegroundWindow() != h) Emit("log", "Windows did not let the app come to the front");
  }
  static readonly string[] ShellClasses = { "Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "XamlExplorerHostIslandWindow", "MultitaskingViewFrame", "ForegroundStaging", "TopLevelWindowForOverflowXamlIsland" };
  static readonly string[] ShellApps = { "searchhost.exe", "searchapp.exe", "startmenuexperiencehost.exe", "shellexperiencehost.exe", "textinputhost.exe", "lockapp.exe" };
  static object Foreground() {
    var h = N.GetForegroundWindow(); var c = new StringBuilder(100); N.GetClassName(h, c, 100); var cls = c.ToString();
    bool full = false, max = false; uint pid; var exe = ExeOf(h, out pid);
    var name = Path.GetFileName(exe).ToLowerInvariant();
    // Start, Search, Task View and other shell pop-ups can cover the screen: they must not hide the taskbar
    bool shell = Array.IndexOf(ShellClasses, cls) >= 0 || Array.IndexOf(ShellApps, name) >= 0 || name.StartsWith("ontos");
    if (h != IntPtr.Zero && !shell) {
      N.RECT r; N.GetWindowRect(h, out r); var mi = new N.MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi);
      N.GetMonitorInfo(N.MonitorFromWindow(h, 2), ref mi);
      max = N.IsZoomed(h);
      full = !max && r.L <= mi.monitor.L && r.T <= mi.monitor.T && r.R >= mi.monitor.R && r.B >= mi.monitor.B;
    }
    return new { full, max, pid = (int)pid, exe = Path.GetFileName(exe) };
  }

  static void Keys_(string combo) {
    var map = new Dictionary<string, byte> { { "win", 0x5B }, { "ctrl", 0x11 }, { "alt", 0x12 }, { "shift", 0x10 }, { "esc", 0x1B },
      { "playpause", 0xB3 }, { "next", 0xB0 }, { "prev", 0xB1 } };
    var keys = new List<byte>();
    foreach (var p in combo.ToLowerInvariant().Split('+')) { byte b; if (map.TryGetValue(p, out b)) keys.Add(b); else if (p.Length == 1) keys.Add((byte)char.ToUpperInvariant(p[0])); }
    foreach (var k in keys) N.keybd_event(k, 0, 0, IntPtr.Zero);
    for (int i = keys.Count - 1; i >= 0; i--) N.keybd_event(keys[i], 0, 2, IntPtr.Zero);
  }

  // ---- taskbar ----
  static IEnumerable<IntPtr> Trays() {
    var main = N.FindWindow("Shell_TrayWnd", null); if (main != IntPtr.Zero) yield return main;
    var h = IntPtr.Zero;
    while ((h = N.FindWindowEx(IntPtr.Zero, h, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) yield return h;
  }
  static string StateFile() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ontos-taskbar.state"); }
  static void BarState(int state) {
    var d = new N.APPBARDATA(); d.cbSize = Marshal.SizeOf(d); d.hWnd = N.FindWindow("Shell_TrayWnd", null); d.lParam = (IntPtr)state; N.SHAppBarMessage(10, ref d);
  }
  static int GetBarState() { var d = new N.APPBARDATA(); d.cbSize = Marshal.SizeOf(d); return (int)N.SHAppBarMessage(4, ref d); }
  static TextWriter Trace_ = TextWriter.Null;
  static void Step(string s) { try { Trace_.WriteLine(s); Trace_.Flush(); } catch (IOException) { } }

  // Explorer keeps re-showing a hidden taskbar (mouse at the bottom edge, app notifications), so
  // instead of hiding it we leave it alone and make it see-through and click-through.
  static void Ghost(IntPtr t, bool on) {
    int ex = N.GetWindowLong(t, -20), want = on ? ex | 0x80000 | 0x20 : ex & ~(0x80000 | 0x20);
    if (on) {
      if (ex == want) return;
      N.SetWindowLong(t, -20, want); N.SetLayeredWindowAttributes(t, 0, 0, 2);
    } else {
      if ((ex & 0x80000) != 0) N.SetLayeredWindowAttributes(t, 0, 255, 2);
      N.SetWindowLong(t, -20, want);
      N.ShowWindow(t, 5); // versions before 1.5 hid it outright
    }
  }
  static void Taskbar(bool hide) {
    if (!hide) { Restore(); return; }
    if (!taskbarHidden) {
      // the state file survives a crash, so the next run can still restore the original setting
      if (File.Exists(StateFile())) int.TryParse(File.ReadAllText(StateFile()), out savedBarState);
      else { savedBarState = GetBarState(); File.WriteAllText(StateFile(), savedBarState.ToString()); }
      BarState(savedBarState | 1); taskbarHidden = true;
    }
    Enforce();
  }
  static void Enforce() {
    if (!taskbarHidden) return;
    foreach (var t in Trays()) Ghost(t, true); // again after an Explorer restart
  }
  static void Restore() {
    if (!taskbarHidden && !File.Exists(StateFile())) return;
    int st = savedBarState; if (File.Exists(StateFile())) int.TryParse(File.ReadAllText(StateFile()), out st);
    foreach (var t in Trays()) Ghost(t, false);
    BarState(st);
    taskbarHidden = false;
    try { File.Delete(StateFile()); } catch { }
  }

  // ---- live wallpaper: put our window behind the desktop icons ----
  static void Wallpaper(IntPtr win, int x, int y, int w, int h) {
    var progman = N.FindWindow("Progman", null); IntPtr res;
    N.SendMessageTimeout(progman, 0x052C, (IntPtr)0xD, (IntPtr)1, 0, 1000, out res);
    N.SetWindowLong(win, -20, N.GetWindowLong(win, -20) | 0x80000);
    N.SetLayeredWindowAttributes(win, 0, 255, 2);
    // drop popup and frame styles: a plain child window is not offset or cut down to the work area
    int style = N.GetWindowLong(win, -16) & ~unchecked((int)0x80000000) & ~(0x00C00000 | 0x00040000 | 0x00080000 | 0x00020000 | 0x00010000 | 0x01000000);
    N.SetWindowLong(win, -16, style | 0x40000000);
    var defview = N.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    if (defview != IntPtr.Zero) {                    // Windows 11 24H2 and later
      N.SetParent(win, progman);
      N.SetWindowPos(win, defview, x, y, w, h, 0x10);
      var ww = N.FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
      if (ww != IntPtr.Zero) N.SetWindowPos(ww, win, 0, 0, 0, 0, 0x13);
    } else {
      IntPtr worker = IntPtr.Zero;
      N.EnumWindows((t, l) => { if (N.FindWindowEx(t, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) worker = N.FindWindowEx(IntPtr.Zero, t, "WorkerW", null); return true; }, IntPtr.Zero);
      N.SetParent(win, worker != IntPtr.Zero ? worker : progman);
      N.SetWindowPos(win, IntPtr.Zero, x, y, w, h, 0x14);
    }
    int vx = N.GetSystemMetrics(76), vy = N.GetSystemMetrics(77); // top-left of all screens together
    var target = new N.RECT { L = vx + x, T = vy + y, R = vx + x + w, B = vy + y + h };
    walls[win] = target;
    N.SetWindowPos(win, IntPtr.Zero, 0, 0, 0, 0, 0x37); // apply the style change
    Emit("log", "wallpaper wanted " + Describe(target) + ", first landed " + Describe(Drawn(win)));
    FitWall(win, target);
    var parent = N.GetAncestor(win, 1);
    N.RECT desk, outer; N.GetWindowRect(parent, out desk); N.GetWindowRect(win, out outer);
    var cls = new StringBuilder(100); N.GetClassName(parent, cls, 100);
    Emit("log", "wallpaper now " + Describe(Drawn(win)) + ", window " + Describe(outer) + ", style " + N.GetWindowLong(win, -16).ToString("X8") + ", inside " + cls + " " + Describe(desk));
  }
  static string Describe(N.RECT r) { return r.L + "," + r.T + " " + (r.R - r.L) + "x" + (r.B - r.T); }
  // where the window really draws, in screen pixels
  static N.RECT Drawn(IntPtr win) {
    N.RECT c; N.GetClientRect(win, out c); var p = new N.POINT(); N.ClientToScreen(win, ref p);
    return new N.RECT { L = p.X, T = p.Y, R = p.X + c.R, B = p.Y + c.B };
  }
  // move by however far off it is, and check again
  static void FitWall(IntPtr win, N.RECT t) {
    var parent = N.GetAncestor(win, 1); if (parent == IntPtr.Zero) return;
    for (int i = 0; i < 3; i++) {
      var d = Drawn(win);
      if (d.L == t.L && d.T == t.T && d.R == t.R && d.B == t.B) return;
      N.RECT wr; N.GetWindowRect(win, out wr); var origin = new N.POINT(); N.ClientToScreen(parent, ref origin);
      int l = wr.L + t.L - d.L, top = wr.T + t.T - d.T, r = wr.R + t.R - d.R, b = wr.B + t.B - d.B;
      N.SetWindowPos(win, IntPtr.Zero, l - origin.X, top - origin.Y, r - l, b - top, 0x14);
    }
  }
  static void FitWalls() {
    foreach (var w in new List<IntPtr>(walls.Keys)) if (N.IsWindow(w)) FitWall(w, walls[w]); else walls.Remove(w);
  }

  // ---- Windows' own volume / brightness popup ----
  // It lives in a small XAML window near the bottom centre. Keeping that window minimised stops it showing.
  static bool hideOsd; static IntPtr osd; static DateTime levelChanged = DateTime.MinValue; static int osdMisses;
  static IEnumerable<IntPtr> Islands() {
    var h = IntPtr.Zero;
    while ((h = N.FindWindowEx(IntPtr.Zero, h, "XamlExplorerHostIslandWindow", null)) != IntPtr.Zero)
      if (N.FindWindowEx(h, IntPtr.Zero, "Windows.UI.Composition.DesktopWindowContentBridge", null) != IntPtr.Zero) yield return h;
  }
  static bool OsdShaped(IntPtr h, out N.RECT r) {
    var wp = new N.WINDOWPLACEMENT(); wp.length = Marshal.SizeOf(typeof(N.WINDOWPLACEMENT));
    r = new N.RECT(); if (!N.GetWindowPlacement(h, ref wp)) return false;
    r = wp.normal;
    var mi = new N.MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi); N.GetMonitorInfo(N.MonitorFromWindow(h, 2), ref mi);
    int mw = mi.monitor.R - mi.monitor.L, mh = mi.monitor.B - mi.monitor.T, w = r.R - r.L, ht = r.B - r.T;
    return w > 0 && ht > 0 && w <= mw * 0.4 && ht <= mh * 0.25 && Math.Abs((r.L + r.R) / 2 - (mi.monitor.L + mi.monitor.R) / 2) <= mw * 0.1 && r.T >= mi.monitor.T + mh * 0.6;
  }
  static void HideOsd() {
    if (!hideOsd) return;
    if (osd != IntPtr.Zero && !N.IsWindow(osd)) osd = IntPtr.Zero; // Explorer restarted
    if (osd == IntPtr.Zero) {
      // only look right after a level change, so no other popup of the same kind can be mistaken for it
      var since = (DateTime.UtcNow - levelChanged).TotalMilliseconds;
      if (since > 2000) return;
      N.RECT r;
      foreach (var h in Islands()) if (N.IsWindowVisible(h) && OsdShaped(h, out r)) { osd = h; Emit("log", "volume popup found at " + Describe(r)); break; }
      if (osd == IntPtr.Zero) {
        if (since > 1000 && osdMisses < 3) {
          osdMisses++; levelChanged = DateTime.MinValue;
          var seen = new StringBuilder("volume popup not recognised; candidates:");
          foreach (var h in Islands()) { OsdShaped(h, out r); seen.Append(" [" + Describe(r) + (N.IsWindowVisible(h) ? " visible]" : " hidden]")); }
          Emit("log", seen.ToString());
        }
        return;
      }
    }
    if (!N.IsIconic(osd)) N.ShowWindow(osd, 7); // minimise without taking focus
  }
  static void ShowOsdAgain() {
    N.RECT r;
    foreach (var h in Islands()) if (N.IsIconic(h) && OsdShaped(h, out r)) { N.ShowWindow(h, 4); N.ShowWindow(h, 0); }
    osd = IntPtr.Zero;
  }

  // volume is checked many times a second so the island reacts as fast as the keys
  static string lastLevel;
  static IAudioEndpointVolume watched; static DateTime watchedAt;
  static void WatchVolume() {
    // looked up again every second or so, in case the default device changed
    if (watched == null || (DateTime.UtcNow - watchedAt).TotalMilliseconds > 1200) { watched = Endpoint(0, 1); watchedAt = DateTime.UtcNow; }
    var e = watched; if (e == null) return;
    float v; bool m; if (e.GetMasterVolumeLevelScalar(out v) != 0) { watched = null; return; } e.GetMute(out m);
    var now = (int)Math.Round(v * 100) + (m ? "m" : "");
    if (now == lastLevel) {
      // at 0% or 100% the keys change nothing, but the island should still answer them
      bool down = N.GetAsyncKeyState(0xAE) < 0, up = N.GetAsyncKeyState(0xAF) < 0;
      var pc = (int)Math.Round(v * 100);
      if (((down && pc == 0) || (up && pc == 100)) && (DateTime.UtcNow - levelChanged).TotalMilliseconds > 250) {
        levelChanged = DateTime.UtcNow; Emit("volumekey", new { volume = pc, muted = m });
      }
      return;
    }
    if (lastLevel != null) levelChanged = DateTime.UtcNow;
    lastLevel = now; HideOsd(); Emit("audio", Audio());
  }
  static ManagementEventWatcher brightnessWatcher; static bool pollBrightness; static int lastBrightness = -1;
  static void BrightnessNow(int v) {
    if (v == lastBrightness) return;
    lastBrightness = v; levelChanged = DateTime.UtcNow; Emit("brightness", v);
  }
  static void WatchBrightness() {
    lastBrightness = Brightness(); if (lastBrightness < 0) return; // no adjustable panel
    try {
      brightnessWatcher = new ManagementEventWatcher(@"root\wmi", "SELECT * FROM WmiMonitorBrightnessEvent");
      brightnessWatcher.EventArrived += (o, a) => BrightnessNow(Convert.ToInt32(a.NewEvent["Brightness"]));
      brightnessWatcher.Start();
    } catch (Exception ex) { pollBrightness = true; Emit("log", "brightness events unavailable, checking instead: " + ex.Message); }
  }

  static void RefreshDesktop() { N.SetWallpaper(0x14, 0, null, 1); walls.Clear(); }

  // ---- stats ----
  static long pIdle, pTotal, pRx, pTx; static DateTime pNet = DateTime.UtcNow;
  static Dictionary<string, CounterSample> pGpu = new Dictionary<string, CounterSample>();
  static int Gpu() {
    try {
      var data = new PerformanceCounterCategory("GPU Engine").ReadCategory()["utilization percentage"];
      var next = new Dictionary<string, CounterSample>(); double sum = 0;
      foreach (System.Collections.DictionaryEntry e in data) {
        var name = (string)e.Key; var s = ((InstanceData)e.Value).Sample; next[name] = s; CounterSample prev;
        if (name.Contains("engtype_3D") && pGpu.TryGetValue(name, out prev)) sum += CounterSample.Calculate(prev, s);
      }
      pGpu = next; return (int)Math.Min(100, Math.Round(sum));
    } catch { return -1; }
  }
  static object Stats(bool gpu) {
    long idle, kern, user; N.GetSystemTimes(out idle, out kern, out user); long total = kern + user;
    int cpu = total == pTotal ? 0 : (int)Math.Round(100.0 * (1 - (double)(idle - pIdle) / (total - pTotal))); pIdle = idle; pTotal = total;
    var m = new N.MEMSTAT(); N.GlobalMemoryStatusEx(m);
    long rx = 0, tx = 0;
    foreach (var n in NetworkInterface.GetAllNetworkInterfaces()) if (n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback) { var s = n.GetIPv4Statistics(); rx += s.BytesReceived; tx += s.BytesSent; }
    var sec = Math.Max(0.5, (DateTime.UtcNow - pNet).TotalSeconds); pNet = DateTime.UtcNow;
    long down = pRx == 0 ? 0 : (long)(Math.Max(0, rx - pRx) / sec), up = pTx == 0 ? 0 : (long)(Math.Max(0, tx - pTx) / sec); pRx = rx; pTx = tx;
    return new { cpu, ram = (int)m.load, gpu = gpu ? Gpu() : -1, down, up };
  }

  static string PowerMode() {
    try { Guid g; N.PowerGetEffectiveOverlayScheme(out g); var s = g.ToString();
      return s.StartsWith("961cc777") ? "battery" : s.StartsWith("ded574b5") || s.StartsWith("3af9b8d9") ? "performance" : "balanced"; }
    catch { return "balanced"; }
  }
  static object System_() { return new { brightness = Brightness(), power = PowerMode(), outputs = Outputs() }; }

  static string S(Dictionary<string, object> a, string k) { object v; return a.TryGetValue(k, out v) && v != null ? v.ToString() : ""; }
  static int I(Dictionary<string, object> a, string k) { int n; int.TryParse(S(a, k), out n); return n; }

  static void Handle(Dictionary<string, object> a) {
    var g = Guid.Empty;
    switch (S(a, "cmd")) {
      case "volume": { var e = Endpoint(0, 1); if (e != null) { e.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, I(a, "value"))) / 100f, ref g); e.SetMute(false, ref g); } break; }
      case "mute": { var e = Endpoint(0, 1); if (e != null) { bool m; e.GetMute(out m); e.SetMute(!m, ref g); } break; }
      case "mic": { var e = Endpoint(1, 2); if (e != null) { bool m; e.GetMute(out m); SetMic(!m); } break; }
      case "brightness": SetBrightness(Math.Max(0, Math.Min(100, I(a, "value")))); break;
      case "output": { var p = (IPolicyConfig)new PolicyConfigCom(); for (int r = 0; r < 3; r++) p.SetDefaultEndpoint(S(a, "id"), r); Emit("system", System_()); break; }
      case "power": {
        var m = S(a, "value"); N.PowerSetActiveOverlayScheme(m == "battery" ? new Guid("961cc777-2547-4f9d-8174-7d86181b8a7a") : m == "performance" ? new Guid("ded574b5-45a0-4f42-8737-46345c09c238") : Guid.Empty);
        Emit("system", System_()); break; }
      case "system": Emit("system", System_()); break;
      case "windows": Emit("windows", Windows()); break;
      case "activate": Activate((IntPtr)long.Parse(S(a, "hwnd"))); break;
      case "close": N.PostMessage((IntPtr)long.Parse(S(a, "hwnd")), 0x10, IntPtr.Zero, IntPtr.Zero); break;
      case "keys": Keys_(S(a, "combo")); break;
      case "taskbar": Taskbar(S(a, "hide") == "True"); break;
      case "refresh": RefreshDesktop(); break;
      case "frostimage": { var data = S(a, "data"); Frost.Picture(data == "" ? null : Convert.FromBase64String(data)); break; }
      case "glassapps":
        bool was = glassOn; string before = glassStyle;
        glassOn = S(a, "on") == "True"; glassAlpha = Math.Max(150, Math.Min(250, I(a, "alpha")));
        glassSkip = S(a, "skip").ToLowerInvariant().Split('|');
        glassStyle = S(a, "style"); uint tint; if (uint.TryParse(S(a, "tint"), out tint)) glassTint = tint;
        if (glassOn && glassStyle != "off" && (!was || before != glassStyle)) TurnOnTransparency();
        Glaze(); break;
      case "osd": hideOsd = S(a, "hide") == "True"; if (!hideOsd) ShowOsdAgain(); break;
      case "wallpaper": Wallpaper((IntPtr)long.Parse(S(a, "hwnd")), I(a, "x"), I(a, "y"), I(a, "w"), I(a, "h")); break;
    }
  }

  static bool wantWindows, wantGpu, wantStats;
  [STAThread] static int Main(string[] args) {
    Trace_ = new StreamWriter(Console.OpenStandardError());
    AppDomain.CurrentDomain.UnhandledException += (o, e) => Step("unhandled: " + e.ExceptionObject);
    Step("start " + Environment.Version);
    N.SetProcessDPIAware();
    if (args.Length > 0 && args[0] == "restore") { Restore(); ShowOsdAgain(); LoadGlazed(); Glaze(); return 0; }
    Output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
    var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    var queue = new Queue<string>(); var eof = false; var signal = new AutoResetEvent(false);
    var reader = new Thread(() => { string line; while ((line = input.ReadLine()) != null) { lock (queue) queue.Enqueue(line); signal.Set(); } eof = true; signal.Set(); });
    reader.IsBackground = true; reader.Start();
    var next = DateTime.UtcNow; int tick = 0; uint copied = 0;
    try { LoadGlazed(); WatchBrightness(); } catch (Exception ex) { Emit("error", ex.Message); }
    // A single thread does all COM and window work.
    while (!eof) {
      signal.WaitOne(60);
      while (true) {
        string line = null; lock (queue) if (queue.Count > 0) line = queue.Dequeue();
        if (line == null) break;
        try {
          var a = Json.Deserialize<Dictionary<string, object>>(line);
          if (S(a, "cmd") == "watch") { wantWindows = S(a, "windows") == "True"; wantGpu = S(a, "gpu") == "True"; wantStats = S(a, "stats") == "True"; }
          else { Step("cmd " + S(a, "cmd")); Handle(a); }
        } catch (Exception ex) { Emit("error", ex.Message); }
      }
      try { Enforce(); WatchVolume(); HideOsd(); } catch (Exception ex) { Emit("error", ex.Message); }
      var clip = N.GetClipboardSequenceNumber(); if (clip != copied) { copied = clip; Emit("clipboard", clip); }
      if (DateTime.UtcNow < next) continue;
      next = DateTime.UtcNow.AddMilliseconds(500); tick++;
      try {
        bool trace = tick <= 20;
        if (trace) Step("audio"); Emit("audio", Audio());
        if (trace) Step("foreground"); Emit("foreground", Foreground());
        if (wantWindows && tick % 2 == 0) { if (trace) Step("windows"); Emit("windows", Windows()); }
        if (wantStats && tick % 2 == 0) { if (trace) Step("stats"); Emit("stats", Stats(wantGpu)); }
        if (trace) Step("tick done");
        if (pollBrightness) BrightnessNow(Brightness());
        FitWalls();
        Glaze();
      } catch (Exception ex) { Emit("error", ex.Message); }
    }
    // Parent exited or crashed: never leave the user without a taskbar.
    Restore();
    if (hideOsd) ShowOsdAgain();
    glassOn = false; Glaze();
    if (brightnessWatcher != null) try { brightnessWatcher.Stop(); } catch (ManagementException) { }
    if (walls.Count > 0) RefreshDesktop();
    return 0;
  }
}
