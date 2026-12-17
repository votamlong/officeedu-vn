param(
  [int]$Port = 3001
)

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
Add-Type -AssemblyName System.Net

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$HudScript = Join-Path $ScriptDir "examHud.ps1"
$WorkDir = Join-Path $env:TEMP "OfficeEduExam"
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null

function Find-OfficeApp($exeName, $ext) {
  $dirs = @(
    "C:\Program Files\Microsoft Office\root\Office16",
    "C:\Program Files\Microsoft Office\Office16",
    "C:\Program Files (x86)\Microsoft Office\root\Office16",
    "C:\Program Files (x86)\Microsoft Office\Office16",
    "C:\Program Files\Microsoft Office\root\Office15",
    "C:\Program Files\Microsoft Office\Office15",
    "C:\Program Files (x86)\Microsoft Office\root\Office15",
    "C:\Program Files (x86)\Microsoft Office\Office15",
    "C:\Program Files\Microsoft Office\Office14",
    "C:\Program Files (x86)\Microsoft Office\Office14",
    "C:\Program Files\Microsoft Office\Office12",
    "C:\Program Files (x86)\Microsoft Office\Office12",
    "D:\Program Files\Microsoft Office\root\Office16",
    "D:\Program Files\Microsoft Office\Office16"
  )
  foreach ($d in $dirs) {
    $p = Join-Path $d $exeName
    if (Test-Path $p) { return @{ path = $p; label = $null } }
  }
  foreach ($rk in @(
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$exeName",
    "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\$exeName",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$exeName"
  )) {
    try {
      $val = (Get-ItemProperty -Path $rk -ErrorAction SilentlyContinue).'(default)'
      if ($val -and (Test-Path $val)) { return @{ path = $val; label = $null } }
    } catch {}
  }
  foreach ($lo in @(
    "C:\Program Files\LibreOffice\program\soffice.exe",
    "C:\Program Files (x86)\LibreOffice\program\soffice.exe"
  )) {
    if (Test-Path $lo) { return @{ path = $lo; label = "LibreOffice" } }
  }
  try {
    $assoc = (Get-ItemProperty -Path "Registry::HKEY_CLASSES_ROOT\$ext" -ErrorAction SilentlyContinue).'(default)'
    if ($assoc) { return @{ path = "default-handler"; label = "Mặc định Windows ($assoc)" } }
  } catch {}
  return @{ path = $null; label = $null }
}

function Get-StatusObj {
  $w = Find-OfficeApp "WINWORD.EXE" ".docx"
  $e = Find-OfficeApp "EXCEL.EXE" ".xlsx"
  $p = Find-OfficeApp "POWERPNT.EXE" ".pptx"
  return @{
    available = $true
    portable = $true
    platform = "win32"
    isWindows = $true
    hudSupported = (Test-Path $HudScript)
    apps = @{
      word = $w.path
      excel = $e.path
      powerpoint = $p.path
    }
    names = @{
      word = $(if ($w.label) { $w.label } elseif ($w.path) { "Microsoft Word (Desktop)" } else { "Chưa cài đặt Word" })
      excel = $(if ($e.label) { $e.label } elseif ($e.path) { "Microsoft Excel (Desktop)" } else { "Chưa cài đặt Excel" })
      powerpoint = $(if ($p.label) { $p.label } elseif ($p.path) { "Microsoft PowerPoint (Desktop)" } else { "Chưa cài đặt PowerPoint" })
    }
  }
}

$script:sessions = @{}
$script:pendingHudRequests = @{}

function Send-Json($res, [int]$status, $obj) {
  $res.StatusCode = $status
  $res.ContentType = "application/json; charset=utf-8"
  $json = ($obj | ConvertTo-Json -Depth 10 -Compress)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
  $res.OutputStream.Close()
}

function Read-BodyJson($req) {
  $sr = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
  $raw = $sr.ReadToEnd()
  if ([string]::IsNullOrWhiteSpace($raw)) { return @{} }
  return ($raw | ConvertFrom-Json)
}

function Read-FileBytesShared($filePath) {
  $snap = "$filePath.snap"
  try {
    return [System.IO.File]::ReadAllBytes($filePath)
  } catch {
    try {
      $fsIn = [System.IO.File]::Open($filePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
      $ms = New-Object System.IO.MemoryStream
      $fsIn.CopyTo($ms)
      $fsIn.Close()
      return $ms.ToArray()
    } catch {
      if (Test-Path $snap) { return [System.IO.File]::ReadAllBytes($snap) }
      throw
    }
  }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()

Write-Host "[OK] OfficeEdu Local Agent dang lang nghe tai http://127.0.0.1:$Port" -ForegroundColor Green
$st = Get-StatusObj
Write-Host "     Word: $($st.names.word) | Excel: $($st.names.excel) | PPT: $($st.names.powerpoint)"

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request
  $res = $ctx.Response

  $origin = $req.Headers["Origin"]
  if (-not $origin) { $origin = "*" }
  $res.Headers.Add("Access-Control-Allow-Origin", $origin)
  $res.Headers.Add("Access-Control-Allow-Private-Network", "true")
  $res.Headers.Add("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
  $res.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Authorization")

  if ($req.HttpMethod -eq "OPTIONS") {
    $res.StatusCode = 204
    $res.OutputStream.Close()
    continue
  }

  $path = $req.Url.AbsolutePath

  try {
    if ($path -eq "/api/desktop-agent/status" -and $req.HttpMethod -eq "GET") {
      Send-Json $res 200 (Get-StatusObj)
      continue
    }

    if ($path -match "^/api/desktop-agent/launch/([^/]+)$" -and $req.HttpMethod -eq "POST") {
      $exId = $Matches[1]
      $body = Read-BodyJson $req
      $ext = if ($body.app -eq "excel") { "xlsx" } elseif ($body.app -eq "powerpoint") { "pptx" } else { "docx" }
      $fileName = if ($body.fileName) { $body.fileName } else { "officeedu-$exId.$ext" }
      $filePath = Join-Path $WorkDir $fileName

      if ($body.fileBase64 -and ($body.reset -or -not (Test-Path $filePath))) {
        $bytes = [Convert]::FromBase64String($body.fileBase64)
        [System.IO.File]::WriteAllBytes($filePath, $bytes)
      }

      $fi = Get-Item $filePath
      $mtimeMs = ([DateTimeOffset]$fi.LastWriteTimeUtc).ToUnixTimeMilliseconds()
      $status = Get-StatusObj
      $appKey = if ($body.app) { $body.app } else { "word" }
      $exePath = $status.apps[$appKey]
      $appLabel = $status.names[$appKey]

      $script:sessions[$exId] = @{ fileName = $fileName; filePath = $filePath; ext = $ext; app = $appKey; appLabel = $appLabel }

      if ($exePath -and $exePath -ne "default-handler" -and (Test-Path $exePath)) {
        Start-Process -FilePath $exePath -ArgumentList "`"$filePath`""
      } else {
        Start-Process -FilePath $filePath
      }

      $hudLaunched = $false
      if ($body.launchHud -ne $false -and (Test-Path $HudScript)) {
        $hudCfgPath = Join-Path $WorkDir "$exId.hud.json"
        $hudCfg = @{
          exerciseId = $exId
          app = $appKey
          appLabel = $appLabel
          title = $(if ($body.title) { $body.title } else { $exId })
          durationSeconds = $(if ($body.durationSeconds) { [int]$body.durationSeconds } else { 1200 })
          tasks = $(if ($body.tasks) { @($body.tasks) } else { @() })
          hints = $(if ($body.hints) { @($body.hints) } else { @() })
          fileName = $fileName
          filePath = $filePath
          initialModifiedMs = $mtimeMs
          token = ""
          apiBase = "http://127.0.0.1:$Port"
        }
        [System.IO.File]::WriteAllText($hudCfgPath, ($hudCfg | ConvertTo-Json -Depth 6), [System.Text.Encoding]::UTF8)
        Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-STA","-WindowStyle","Minimized","-File","`"$HudScript`"","-ConfigPath","`"$hudCfgPath`""
        $hudLaunched = $true
      }

      Send-Json $res 200 @{
        ok = $true
        portable = $true
        fileName = $fileName
        filePath = $filePath
        ext = $ext
        appLabel = $appLabel
        hudLaunched = $hudLaunched
        lastModifiedMs = $mtimeMs
      }
      continue
    }

    if ($path -match "^/api/desktop-agent/hud/([^/]+)$" -and $req.HttpMethod -eq "POST") {
      $exId = $Matches[1]
      $sess = $script:sessions[$exId]
      if (-not $sess) { Send-Json $res 400 @{ error = "Chưa mở bài thi." }; continue }
      $hudCfgPath = Join-Path $WorkDir "$exId.hud.json"
      if (Test-Path $hudCfgPath) {
        Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-STA","-WindowStyle","Minimized","-File","`"$HudScript`"","-ConfigPath","`"$hudCfgPath`""
      }
      Send-Json $res 200 @{ ok = $true; fileName = $sess.fileName }
      continue
    }

    if ($path -match "^/api/desktop-agent/poll/([^/]+)$" -and $req.HttpMethod -eq "GET") {
      $exId = $Matches[1]
      $sess = $script:sessions[$exId]
      if (-not $sess -or -not (Test-Path $sess.filePath)) {
        Send-Json $res 200 @{ exists = $false; portable = $true }
        continue
      }
      $fi = Get-Item $sess.filePath
      $mtimeMs = ([DateTimeOffset]$fi.LastWriteTimeUtc).ToUnixTimeMilliseconds()
      $pending = $script:pendingHudRequests[$exId]
      if ($pending) { $script:pendingHudRequests.Remove($exId) }
      Send-Json $res 200 @{
        exists = $true
        portable = $true
        fileName = $sess.fileName
        filePath = $sess.filePath
        ext = $sess.ext
        sizeBytes = $fi.Length
        lastModifiedMs = $mtimeMs
        hudCollectRequested = [bool]$pending
        hudDryRun = $(if ($pending) { [bool]$pending.dryRun } else { $false })
      }
      continue
    }

    if ($path -match "^/api/desktop-agent/collect/([^/]+)$" -and $req.HttpMethod -eq "POST") {
      $exId = $Matches[1]
      $body = Read-BodyJson $req
      $sess = $script:sessions[$exId]
      if (-not $sess -or -not (Test-Path $sess.filePath)) {
        Send-Json $res 400 @{ error = "Chưa tìm thấy tệp bài thi trên máy." }
        continue
      }

      if ($body.source -eq "skillsbox-hud") {
        $script:pendingHudRequests[$exId] = @{ dryRun = [bool]$body.dryRun; ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
        Send-Json $res 200 @{
          portableRelay = $true
          report = @{
            totalScore = 0
            layer1Score = 0
            layer2Score = 0
            passed = $false
            summary = "Đã lưu tệp và gửi lệnh chấm tự động sang cửa sổ trình duyệt OfficeEdu VN!"
            criteria = @()
          }
        }
        continue
      }

      $fileBytes = Read-FileBytesShared $sess.filePath
      Send-Json $res 200 @{
        portable = $true
        fileName = $sess.fileName
        fileBase64 = [Convert]::ToBase64String($fileBytes)
      }
      continue
    }

    Send-Json $res 404 @{ error = "Not Found" }
  } catch {
    Send-Json $res 400 @{ error = $_.Exception.Message }
  }
}
