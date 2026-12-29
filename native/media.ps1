# Ontos media + radio bridge (Windows PowerShell 5.1). JSON lines on stdin/stdout.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) {
  $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $t.Wait(3000)) { return $null }
  $t.Result
}
function Send($type, $data) {
  [Console]::Out.WriteLine((@{ type = $type; data = $data } | ConvertTo-Json -Compress -Depth 4))
  [Console]::Out.Flush()
}

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$artKey = ''; $art = ''; $sentArt = $null; $radios = $null; $tick = 0; $changedAt = 0

$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
function Get-Art($thumb) {
  if (-not $thumb) { return '' }
  try {
    $s = Await ($thumb.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    if (-not $s) { Send 'log' 'thumbnail: could not open'; return '' }
    # PowerShell sees this stream as a bare COM object; calling through reflection casts it properly
    $net = $asStream.Invoke($null, [object[]]@($s.psobject.BaseObject))
    $ms = New-Object System.IO.MemoryStream
    $net.CopyTo($ms)
    $bytes = $ms.ToArray()
    if ($bytes.Length -lt 100 -or $bytes.Length -gt 3MB) { Send 'log' "thumbnail: unusable size $($bytes.Length)"; return '' }
    $mime = if ($bytes[0] -eq 0xFF) { 'image/jpeg' } else { 'image/png' }
    "data:$mime;base64," + [Convert]::ToBase64String($bytes)
  } catch { Send 'log' "thumbnail: $($_.Exception.Message)"; return '' }
}
function Send-Radios {
  $list = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
  $script:radios = $list
  Send 'radios' @($list | ForEach-Object { @{ kind = "$($_.Kind)"; name = $_.Name; on = ("$($_.State)" -eq 'On') } })
}

# Windows' "current" session can jump to another app once a video is paused, so stick with what was playing.
$lastApp = ''
function Get-Session {
  $current = $mgr.GetCurrentSession()
  $all = @($mgr.GetSessions())
  $playing = @($all | Where-Object { "$($_.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing' })
  if ($playing.Count) {
    foreach ($app in @($script:lastApp, $current.SourceAppUserModelId)) { foreach ($s in $playing) { if ($s.SourceAppUserModelId -eq $app) { return $s } } }
    return $playing[0]
  }
  foreach ($s in $all) { if ($s.SourceAppUserModelId -eq $script:lastApp) { return $s } }
  $current
}

# [Console]::In.ReadLineAsync() blocks, so wrap the raw stream
$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$read = $stdin.ReadLineAsync()
while ($true) {
  if ($read.IsCompleted) {
    if ($null -eq $read.Result) { break }
    $c = $read.Result | ConvertFrom-Json
    $session = Get-Session
    switch ($c.cmd) {
      'playpause' { $ok = Await ($session.TryTogglePlayPauseAsync()) ([bool]); Send 'log' "media play/pause on $($session.SourceAppUserModelId): $ok" }
      'next'      { $ok = Await ($session.TrySkipNextAsync()) ([bool]); Send 'log' "media next on $($session.SourceAppUserModelId): $ok" }
      'prev'      { $ok = Await ($session.TrySkipPreviousAsync()) ([bool]); Send 'log' "media previous on $($session.SourceAppUserModelId): $ok" }
      'seek'      { $null = Await ($session.TryChangePlaybackPositionAsync([long]($c.value * 10000000))) ([bool]) }
      'radio'     {
        $null = Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
        foreach ($r in $radios) { if ("$($r.Kind)" -eq $c.kind) {
          $state = [Windows.Devices.Radios.RadioState]$(if ("$($r.State)" -eq 'On') { 'Off' } else { 'On' })
          $null = Await ($r.SetStateAsync($state)) ([Windows.Devices.Radios.RadioAccessStatus]) } }
        Send-Radios
      }
    }
    $read = $stdin.ReadLineAsync()
    continue
  }
  $session = Get-Session
  if ($session) {
    $lastApp = $session.SourceAppUserModelId
    $p = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $t = $session.GetTimelineProperties()
    $playing = "$($session.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing'
    $key = "$($p.Title)|$($p.Artist)"
    if ($key -ne $artKey) { $artKey = $key; $changedAt = $tick; $art = Get-Art $p.Thumbnail }
    elseif ($tick - $changedAt -eq 3 -or (-not $art -and $tick % 6 -eq 0)) { $art = Get-Art $p.Thumbnail }
    $pos = $t.Position.TotalSeconds
    if ($playing -and $t.LastUpdatedTime.Year -gt 2000) { $pos += ([DateTimeOffset]::Now - $t.LastUpdatedTime).TotalSeconds }
    $dur = $t.EndTime.TotalSeconds
    if ($dur -gt 0 -and $pos -gt $dur) { $pos = $dur }
    $now = @{ title = $p.Title; artist = $p.Artist; app = $session.SourceAppUserModelId; playing = $playing; position = [math]::Round($pos, 1); duration = [math]::Round($dur, 1) }
    # the cover is big and slow to encode: only send it when it changes
    if ($art -cne $sentArt) { $now.art = $art; $sentArt = $art }
    Send 'media' $now
  } else { Send 'media' $null }
  if ($tick % 20 -eq 0) { Send-Radios }
  $tick++
  $wait = if ($session -and $playing) { 800 } else { 1400 }
  $null = $read.Wait($wait) # a command cuts the wait short
}
