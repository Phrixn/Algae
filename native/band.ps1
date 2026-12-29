# algae top band: an invisible Windows app bar, so maximized windows stay below the island.
# Runs in Windows PowerShell 5.1, separate from the other helpers so nothing else can take it down.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Send($type, $data) {
  [Console]::Out.WriteLine((@{ type = $type; data = $data } | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
}
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class algaeBar {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct APPBARDATA { public int cbSize; public IntPtr hWnd; public uint msg; public uint edge; public RECT rc; public IntPtr lParam; }
  [DllImport("shell32.dll")] static extern IntPtr SHAppBarMessage(uint m, ref APPBARDATA d);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int ht, uint f);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint p, ref RECT r, uint f);
  static APPBARDATA Data(IntPtr h) { APPBARDATA d = new APPBARDATA(); d.cbSize = Marshal.SizeOf(typeof(APPBARDATA)); d.hWnd = h; d.msg = 0x8001; return d; }
  // tool window, click-through, layered, never activated
  public static void Prepare(IntPtr h) { SetWindowLong(h, -20, GetWindowLong(h, -20) | 0x80 | 0x20 | 0x80000 | 0x08000000); }
  // how much of the screen is kept free at the top or bottom edge
  public static int Gap(bool bottom) { RECT r = new RECT(); SystemParametersInfo(0x30, 0, ref r, 0); return bottom ? GetSystemMetrics(1) - r.B : r.T; }
  public static void Remove(IntPtr h) { APPBARDATA d = Data(h); SHAppBarMessage(1, ref d); ShowWindow(h, 0); }
  public static void Reserve(IntPtr h, int height, bool bottom) {
    Remove(h);
    ShowWindow(h, 4);
    APPBARDATA d = Data(h); SHAppBarMessage(0, ref d);
    int screen = GetSystemMetrics(1);
    d.edge = bottom ? 3u : 1u; d.rc.L = 0; d.rc.R = GetSystemMetrics(0);
    d.rc.T = bottom ? screen - height : 0; d.rc.B = bottom ? screen : height;
    SHAppBarMessage(2, ref d);
    if (bottom) d.rc.T = d.rc.B - height; else d.rc.B = d.rc.T + height;
    SHAppBarMessage(3, ref d);
    SetWindowPos(h, IntPtr.Zero, d.rc.L, d.rc.T, d.rc.R - d.rc.L, height, 0x14);
  }
}
'@
  $null = [algaeBar]::SetProcessDPIAware()
  $bars = @{}
  foreach ($edge in 'top', 'bottom') {
    $form = New-Object System.Windows.Forms.Form
    $form.FormBorderStyle = 'None'; $form.ShowInTaskbar = $false; $form.StartPosition = 'Manual'; $form.Opacity = 0
    [algaeBar]::Prepare($form.Handle)
    $bars[$edge] = @{ form = $form; handle = $form.Handle; wanted = 0; reserved = 0; retries = 0 }
  }
  function Settle { for ($i = 0; $i -lt 5; $i++) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 100 } }
  function Set-Bar($edge, $height) {
    $bar = $bars[$edge]; $low = $edge -eq 'bottom'; $bar.wanted = $height; $bar.retries = 0
    if ($height -le 0) { if ($bar.reserved) { [algaeBar]::Remove($bar.handle); $bar.reserved = 0; Settle } }
    elseif ($height -ne $bar.reserved -or [algaeBar]::Gap($low) -ne $height) {
      [algaeBar]::Reserve($bar.handle, $height, $low); $bar.reserved = $height; Settle
    }
  }
  function Report { Send 'band' @{ wanted = $bars.top.wanted; top = [algaeBar]::Gap($false); wantedBottom = $bars.bottom.wanted; bottom = [algaeBar]::Gap($true) } }

  $tick = 0
  $stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
  $read = $stdin.ReadLineAsync()
  while ($true) {
    [System.Windows.Forms.Application]::DoEvents()
    if ($read.IsCompleted) {
      if ($null -eq $read.Result) { break }
      $c = $read.Result | ConvertFrom-Json
      if ($c.cmd -eq 'band') {
        Set-Bar 'top' ([int]$c.height)
        Set-Bar 'bottom' ([int]$c.bottom)
        Report
      }
      $read = $stdin.ReadLineAsync()
    }
    # Explorer restarts, screen changes and the taskbar moving can shift a reservation: check every few seconds
    $tick++
    if ($tick -ge 20) {
      $tick = 0
      foreach ($edge in 'top', 'bottom') {
        $bar = $bars[$edge]
        if ($bar.wanted -gt 0 -and [algaeBar]::Gap($edge -eq 'bottom') -ne $bar.wanted -and $bar.retries -lt 5) {
          $bar.retries++
          [algaeBar]::Reserve($bar.handle, $bar.wanted, ($edge -eq 'bottom')); Settle
          Report
        }
      }
    }
    Start-Sleep -Milliseconds 200
  }
  foreach ($edge in 'top', 'bottom') { [algaeBar]::Remove($bars[$edge].handle) }
} catch {
  Send 'log' "band: $($_.Exception.Message)"
  exit 1
}
