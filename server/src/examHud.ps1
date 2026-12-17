param(
  [Parameter(Mandatory=$true)][string]$ConfigPath
)

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

# Win32 API for hiding only the console host & snapping the real Word/Excel/PowerPoint window below the Skillsbox Top Bar
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public class OfficeWin32 {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("kernel32.dll")]
  public static extern IntPtr GetConsoleWindow();

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

  public static void HideConsole() {
    IntPtr hConsole = GetConsoleWindow();
    if (hConsole != IntPtr.Zero) {
      ShowWindow(hConsole, 0);
    }
  }

  public static IntPtr FindOfficeWindow(string targetFileName, string processName) {
    IntPtr found = IntPtr.Zero;
    string fileBase = System.IO.Path.GetFileNameWithoutExtension(targetFileName).ToLowerInvariant();
    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      var sb = new StringBuilder(512);
      GetWindowText(hWnd, sb, sb.Capacity);
      string title = sb.ToString().ToLowerInvariant();
      if (string.IsNullOrWhiteSpace(title)) return true;
      if (title.Contains(fileBase)) {
        found = hWnd;
        return false;
      }
      uint pid;
      GetWindowThreadProcessId(hWnd, out pid);
      try {
        var proc = System.Diagnostics.Process.GetProcessById((int)pid);
        if (proc.ProcessName.Equals(processName, StringComparison.OrdinalIgnoreCase) &&
            (title.Contains("word") || title.Contains("excel") || title.Contains("powerpoint") || title.Contains("libreoffice"))) {
          found = hWnd;
        }
      } catch {}
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

[OfficeWin32]::HideConsole()

$jsonRaw = [System.IO.File]::ReadAllText($ConfigPath, [System.Text.Encoding]::UTF8)
$cfg = $jsonRaw | ConvertFrom-Json

$procNameMap = @{
  'word'       = 'WINWORD'
  'excel'      = 'EXCEL'
  'powerpoint' = 'POWERPNT'
}
$targetProcName = $procNameMap[$cfg.app]
if (-not $targetProcName) { $targetProcName = 'WINWORD' }

$appColorHex = switch ($cfg.app) {
  'word'       { '#185ABD' }
  'excel'      { '#107C41' }
  'powerpoint' { '#C43E1C' }
  default      { '#185ABD' }
}
$appColor   = [System.Drawing.ColorTranslator]::FromHtml($appColorHex)
$skillsBlue = [System.Drawing.ColorTranslator]::FromHtml('#0B74B8')
$passColor  = [System.Drawing.ColorTranslator]::FromHtml('#16A34A')
$failColor  = [System.Drawing.ColorTranslator]::FromHtml('#DC2626')
$flagColor  = [System.Drawing.ColorTranslator]::FromHtml('#F59E0B')
$borderGray = [System.Drawing.ColorTranslator]::FromHtml('#CBD5E1')

$screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$hudHeight = 236

# Main Skillsbox Top Dock Form (spans full width at top, TopMost = true)
$form = New-Object System.Windows.Forms.Form
$form.Text = "OfficeEdu VN — Skillsbox ICDL/MOS ($($cfg.appLabel))"
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.ShowInTaskbar = $true
$form.TopMost = $true
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$form.Left = $screen.Left
$form.Top = $screen.Top
$form.Width = $screen.Width
$form.Height = $hudHeight
$form.BackColor = [System.Drawing.Color]::White
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)

# Helper function to snap real Office window below the Skillsbox Top Bar
function Snap-OfficeWindow {
  $hwnd = [OfficeWin32]::FindOfficeWindow($cfg.fileName, $targetProcName)
  if ($hwnd -ne [IntPtr]::Zero) {
    [OfficeWin32]::ShowWindow($hwnd, 9) | Out-Null # SW_RESTORE
    $officeTop = $screen.Top + $form.Height
    $officeHeight = [Math]::Max(300, $screen.Height - $form.Height)
    [OfficeWin32]::MoveWindow($hwnd, $screen.Left, $officeTop, $screen.Width, $officeHeight, $true) | Out-Null
    return $true
  }
  return $false
}

# =========================================================================
# ROW 1: Skillsbox Header Bar (Brand + Prev/Nav/Next + Timer + Suspend/End)
# =========================================================================
$topBar = New-Object System.Windows.Forms.Panel
$topBar.Left = 0
$topBar.Top = 0
$topBar.Width = $screen.Width
$topBar.Height = 52
$topBar.BackColor = [System.Drawing.ColorTranslator]::FromHtml('#F8FAFC')
$form.Controls.Add($topBar)

$lblBrand = New-Object System.Windows.Forms.Label
$lblBrand.Text = " OfficeEdu | Skillsbox"
$lblBrand.ForeColor = $skillsBlue
$lblBrand.Font = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold)
$lblBrand.Left = 10
$lblBrand.Top = 8
$lblBrand.Width = 235
$lblBrand.Height = 36
$lblBrand.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft
$topBar.Controls.Add($lblBrand)

function New-TopBtn($text, $left, $width, $bgHex, $fgColor) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $text
  $b.Left = $left
  $b.Top = 9
  $b.Width = $width
  $b.Height = 34
  $b.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
  $b.FlatAppearance.BorderColor = $borderGray
  $b.FlatAppearance.BorderSize = 1
  $b.BackColor = [System.Drawing.ColorTranslator]::FromHtml($bgHex)
  $b.ForeColor = $fgColor
  $b.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
  $topBar.Controls.Add($b)
  return $b
}

$btnPrev = New-TopBtn "Trước" 252 72 '#E2E8F0' ([System.Drawing.Color]::FromArgb(30,41,59))
$btnNav  = New-TopBtn "Sắp xếp lại Office" 330 140 '#E2E8F0' ([System.Drawing.Color]::FromArgb(30,41,59))
$btnNext = New-TopBtn "Tiếp" 476 72 '#E2E8F0' ([System.Drawing.Color]::FromArgb(30,41,59))

$lblAppBadge = New-Object System.Windows.Forms.Label
$lblAppBadge.Text = " $($cfg.appLabel) "
$lblAppBadge.BackColor = $appColor
$lblAppBadge.ForeColor = [System.Drawing.Color]::White
$lblAppBadge.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$lblAppBadge.Left = 560
$lblAppBadge.Top = 14
$lblAppBadge.AutoSize = $true
$lblAppBadge.Padding = New-Object System.Windows.Forms.Padding(6, 3, 6, 3)
$topBar.Controls.Add($lblAppBadge)

# Right side controls in Row 1
$script:secondsLeft = [int]$cfg.durationSeconds
if ($script:secondsLeft -le 0) { $script:secondsLeft = 1200 }
$script:paused = $false

$lblTimer = New-Object System.Windows.Forms.Label
$lblTimer.Left = $screen.Width - 450
$lblTimer.Top = 10
$lblTimer.Width = 90
$lblTimer.Height = 32
$lblTimer.Font = New-Object System.Drawing.Font("Consolas", 13, [System.Drawing.FontStyle]::Bold)
$lblTimer.ForeColor = $appColor
$lblTimer.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
$topBar.Controls.Add($lblTimer)

$btnHint    = New-TopBtn "Gợi ý" ($screen.Width - 352) 76 '#FEF3C7' ([System.Drawing.Color]::FromArgb(146,64,14))
$btnSuspend = New-TopBtn "|| Tạm dừng" ($screen.Width - 270) 110 '#F1F5F9' ([System.Drawing.Color]::FromArgb(30,41,59))
$btnEndTest = New-TopBtn "✕ Kết thúc thi" ($screen.Width - 154) 138 '#FEE2E2' $failColor

# =========================================================================
# ROW 2: Question Prompt Display Area
# =========================================================================
$promptPanel = New-Object System.Windows.Forms.Panel
$promptPanel.Left = 0
$promptPanel.Top = 52
$promptPanel.Width = $screen.Width
$promptPanel.Height = 132
$promptPanel.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($promptPanel)

$lblExerciseSub = New-Object System.Windows.Forms.Label
$lblExerciseSub.Left = 18
$lblExerciseSub.Top = 6
$lblExerciseSub.Width = $screen.Width - 360
$lblExerciseSub.Height = 20
$lblExerciseSub.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblExerciseSub.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#64748B')
$lblExerciseSub.Text = "ĐỀ BÀI: $($cfg.title)"
$promptPanel.Controls.Add($lblExerciseSub)

$lblSaveStatus = New-Object System.Windows.Forms.Label
$lblSaveStatus.Left = $screen.Width - 335
$lblSaveStatus.Top = 6
$lblSaveStatus.Width = 320
$lblSaveStatus.Height = 20
$lblSaveStatus.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblSaveStatus.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#475569')
$lblSaveStatus.TextAlign = [System.Drawing.ContentAlignment]::MiddleRight
$lblSaveStatus.Text = "Tệp: $($cfg.fileName) (Nhấn Ctrl+S khi làm)"
$promptPanel.Controls.Add($lblSaveStatus)

$txtPrompt = New-Object System.Windows.Forms.TextBox
$txtPrompt.Multiline = $true
$txtPrompt.ReadOnly = $true
$txtPrompt.BorderStyle = [System.Windows.Forms.BorderStyle]::None
$txtPrompt.BackColor = [System.Drawing.Color]::White
$txtPrompt.Font = New-Object System.Drawing.Font("Segoe UI", 12)
$txtPrompt.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#0F172A')
$txtPrompt.Left = 18
$txtPrompt.Top = 30
$txtPrompt.Width = $screen.Width - 36
$txtPrompt.Height = 94
$promptPanel.Controls.Add($txtPrompt)

# =========================================================================
# ROW 3: Question Number Strip + Flag / Clear / Answer (Skillsbox style)
# =========================================================================
$bottomBar = New-Object System.Windows.Forms.Panel
$bottomBar.Left = 0
$bottomBar.Top = 184
$bottomBar.Width = $screen.Width
$bottomBar.Height = 50
$bottomBar.BackColor = [System.Drawing.ColorTranslator]::FromHtml('#F8FAFC')
$form.Controls.Add($bottomBar)

# Separator border line
$sep = New-Object System.Windows.Forms.Panel
$sep.Left = 0
$sep.Top = 0
$sep.Width = $screen.Width
$sep.Height = 1
$sep.BackColor = $borderGray
$bottomBar.Controls.Add($sep)

$tasks = @($cfg.tasks)
$hints = @($cfg.hints)
$script:currentIdx = 0
$script:answeredMap = @{}
$script:flaggedMap = @{}

$btnFirstArrow = New-Object System.Windows.Forms.Button
$btnFirstArrow.Text = "«"
$btnFirstArrow.Left = 14
$btnFirstArrow.Top = 8
$btnFirstArrow.Width = 34
$btnFirstArrow.Height = 34
$btnFirstArrow.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnFirstArrow.FlatAppearance.BorderColor = $borderGray
$btnFirstArrow.BackColor = [System.Drawing.Color]::White
$bottomBar.Controls.Add($btnFirstArrow)

$qX = 52
$script:qButtons = @()
for ($i = 0; $i -lt $tasks.Count; $i++) {
  $qb = New-Object System.Windows.Forms.Button
  $qb.Text = "$($i + 1)"
  $qb.Tag = $i
  $qb.Left = $qX
  $qb.Top = 8
  $qb.Width = 38
  $qb.Height = 34
  $qb.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
  $qb.FlatAppearance.BorderColor = $borderGray
  $qb.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
  $bottomBar.Controls.Add($qb)
  $script:qButtons += $qb
  $qX += 42
}

$btnLastArrow = New-Object System.Windows.Forms.Button
$btnLastArrow.Text = "»"
$btnLastArrow.Left = $qX
$btnLastArrow.Top = 8
$btnLastArrow.Width = 34
$btnLastArrow.Height = 34
$btnLastArrow.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnLastArrow.FlatAppearance.BorderColor = $borderGray
$btnLastArrow.BackColor = [System.Drawing.Color]::White
$bottomBar.Controls.Add($btnLastArrow)

$lblScorePill = New-Object System.Windows.Forms.Label
$lblScorePill.Left = $qX + 46
$lblScorePill.Top = 10
$lblScorePill.Width = 280
$lblScorePill.Height = 30
$lblScorePill.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$lblScorePill.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#334155')
$lblScorePill.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft
$lblScorePill.Text = "Tiến độ: 0/$($tasks.Count) | Điểm: Chưa chấm"
$bottomBar.Controls.Add($lblScorePill)

# Right buttons: Flag, Clear, Answer (bright Skillsbox blue)
$btnFlag = New-Object System.Windows.Forms.Button
$btnFlag.Text = "⚑ Đánh dấu"
$btnFlag.Left = $screen.Width - 360
$btnFlag.Top = 8
$btnFlag.Width = 102
$btnFlag.Height = 34
$btnFlag.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnFlag.FlatAppearance.BorderColor = $borderGray
$btnFlag.BackColor = [System.Drawing.Color]::White
$btnFlag.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$bottomBar.Controls.Add($btnFlag)

$btnClear = New-Object System.Windows.Forms.Button
$btnClear.Text = "↻ Bỏ đánh dấu"
$btnClear.Left = $screen.Width - 252
$btnClear.Top = 8
$btnClear.Width = 110
$btnClear.Height = 34
$btnClear.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnClear.FlatAppearance.BorderColor = $borderGray
$btnClear.BackColor = [System.Drawing.Color]::White
$btnClear.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$bottomBar.Controls.Add($btnClear)

$btnAnswer = New-Object System.Windows.Forms.Button
$btnAnswer.Text = "Answer (Chấm)"
$btnAnswer.Left = $screen.Width - 136
$btnAnswer.Top = 8
$btnAnswer.Width = 122
$btnAnswer.Height = 34
$btnAnswer.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnAnswer.FlatAppearance.BorderSize = 0
$btnAnswer.BackColor = $skillsBlue
$btnAnswer.ForeColor = [System.Drawing.Color]::White
$btnAnswer.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$bottomBar.Controls.Add($btnAnswer)

# Bottom separator border
$botBorder = New-Object System.Windows.Forms.Panel
$botBorder.Left = 0
$botBorder.Top = $hudHeight - 2
$botBorder.Width = $screen.Width
$botBorder.Height = 2
$botBorder.BackColor = $skillsBlue
$form.Controls.Add($botBorder)
$botBorder.BringToFront()

$script:lastScoreText = "Chưa chấm"

function Refresh-QuestionUI {
  if ($tasks.Count -eq 0) {
    $txtPrompt.Text = "Không có yêu cầu."
    return
  }
  $idx = $script:currentIdx
  $txtPrompt.Text = "Câu $($idx + 1) / $($tasks.Count): $($tasks[$idx])"

  $doneCnt = 0
  for ($i = 0; $i -lt $tasks.Count; $i++) {
    $qb = $script:qButtons[$i]
    $isDone = [bool]$script:answeredMap[$i]
    $isFlag = [bool]$script:flaggedMap[$i]
    if ($isDone) { $doneCnt++ }

    if ($i -eq $idx) {
      $qb.BackColor = $skillsBlue
      $qb.ForeColor = [System.Drawing.Color]::White
    } elseif ($isFlag) {
      $qb.BackColor = $flagColor
      $qb.ForeColor = [System.Drawing.Color]::White
    } elseif ($isDone) {
      $qb.BackColor = [System.Drawing.ColorTranslator]::FromHtml('#DCFCE7')
      $qb.ForeColor = $passColor
    } else {
      $qb.BackColor = [System.Drawing.Color]::White
      $qb.ForeColor = [System.Drawing.Color]::Black
    }
  }
  $lblScorePill.Text = "Hoàn thành: $doneCnt/$($tasks.Count) | Điểm: $($script:lastScoreText)"
}

foreach ($qb in $script:qButtons) {
  $qb.Add_Click({
    param($sender, $e)
    $script:currentIdx = [int]$sender.Tag
    Refresh-QuestionUI
  })
}

$btnPrev.Add_Click({ if ($script:currentIdx -gt 0) { $script:currentIdx--; Refresh-QuestionUI } })
$btnFirstArrow.Add_Click({ $script:currentIdx = 0; Refresh-QuestionUI })
$btnNext.Add_Click({ if ($script:currentIdx -lt ($tasks.Count - 1)) { $script:currentIdx++; Refresh-QuestionUI } })
$btnLastArrow.Add_Click({ $script:currentIdx = [Math]::Max(0, $tasks.Count - 1); Refresh-QuestionUI })

$btnNav.Add_Click({
  $ok = Snap-OfficeWindow
  if (-not $ok) {
    [System.Windows.Forms.MessageBox]::Show("Chưa tìm thấy cửa sổ $($cfg.appLabel) đang mở.", "Thông báo", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null
  }
})

$btnFlag.Add_Click({
  $script:flaggedMap[$script:currentIdx] = -not [bool]$script:flaggedMap[$script:currentIdx]
  Refresh-QuestionUI
})

$btnClear.Add_Click({
  $script:answeredMap[$script:currentIdx] = $false
  $script:flaggedMap[$script:currentIdx] = $false
  Refresh-QuestionUI
})

$btnHint.Add_Click({
  $msg = if ($hints.Count -gt 0) { "• " + ($hints -join "`r`n• ") } else { "Nhấn Ctrl+S để lưu tệp trước khi chấm." }
  [System.Windows.Forms.MessageBox]::Show($msg, "Gợi ý - OfficeEdu VN", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null
})

$btnSuspend.Add_Click({
  $script:paused = -not $script:paused
  $btnSuspend.Text = if ($script:paused) { "▶ Tiếp tục" } else { "|| Tạm dừng" }
})

# Try saving open Office document via COM + snapshot-reading even if Office keeps a lock
function Try-SaveAndSnapshot {
  try {
    if ($cfg.app -eq 'word') {
      $w = [Runtime.InteropServices.Marshal]::GetActiveObject("Word.Application")
      if ($w -and $w.ActiveDocument) { $w.ActiveDocument.Save() }
    } elseif ($cfg.app -eq 'excel') {
      $e = [Runtime.InteropServices.Marshal]::GetActiveObject("Excel.Application")
      if ($e -and $e.ActiveWorkbook) { $e.ActiveWorkbook.Save() }
    } elseif ($cfg.app -eq 'powerpoint') {
      $p = [Runtime.InteropServices.Marshal]::GetActiveObject("PowerPoint.Application")
      if ($p -and $p.ActivePresentation) { $p.ActivePresentation.Save() }
    }
  } catch {
    # Ignore COM error if user hasn't saved or COM unavailable
  }

  # Read bytes with FileShare.ReadWrite so locked files can still be snapshotted
  if (Test-Path $cfg.filePath) {
    $snapPath = "$($cfg.filePath).snap"
    try {
      $fsIn = [System.IO.File]::Open($cfg.filePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
      $fsOut = [System.IO.File]::Open($snapPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
      $fsIn.CopyTo($fsOut)
      $fsOut.Close()
      $fsIn.Close()
      return $snapPath
    } catch {
      try { if ($fsIn) { $fsIn.Close() } } catch {}
      try { if ($fsOut) { $fsOut.Close() } } catch {}
    }
  }
  return $null
}

function Invoke-SkillsboxGrade([bool]$isFinalSubmit) {
  $script:answeredMap[$script:currentIdx] = $true
  $lblScorePill.Text = "Đang thu bài từ Office & chấm 2 lớp..."
  $form.Refresh()

  Try-SaveAndSnapshot | Out-Null

  try {
    $headers = @{}
    if ($cfg.token) { $headers["Authorization"] = "Bearer $($cfg.token)" }
    $bodyObj = @{ dryRun = (-not $isFinalSubmit); source = "skillsbox-hud" } | ConvertTo-Json
    $url = "$($cfg.apiBase)/api/desktop-agent/collect/$($cfg.exerciseId)"
    $resp = Invoke-RestMethod -Uri $url -Method Post -Headers $headers -ContentType "application/json; charset=utf-8" -Body $bodyObj

    if ($resp.portableRelay) {
      $script:lastScoreText = "Đã gửi về Web chấm!"
      $lblScorePill.ForeColor = $skillsBlue
      Refresh-QuestionUI
      if ($isFinalSubmit) {
        [System.Windows.Forms.MessageBox]::Show(
          "Đã lưu tệp bài thi và gửi sang cửa sổ trình duyệt OfficeEdu VN để chấm điểm chi tiết 2 lớp!",
          "Đã thu bài - OfficeEdu VN",
          [System.Windows.Forms.MessageBoxButtons]::OK,
          [System.Windows.Forms.MessageBoxIcon]::Information
        ) | Out-Null
        $form.Close()
      } elseif ($script:currentIdx -lt ($tasks.Count - 1)) {
        $script:currentIdx++
        Refresh-QuestionUI
      }
      return
    }

    $r = $resp.report
    $script:lastScoreText = "$($r.totalScore)/10 (" + $(if ($r.passed) { "Đạt" } else { "Chưa đạt" }) + ")"
    $lblScorePill.ForeColor = if ($r.passed) { $passColor } else { $failColor }
    Refresh-QuestionUI

    if ($isFinalSubmit) {
      $details = @()
      foreach ($c in $r.criteria) {
        $mark = if ($c.passed) { "[ĐẠT]" } else { "[CHƯA ĐẠT]" }
        $details += "$mark [Lớp $($c.layer)] $($c.title)`r`n    -> $($c.hint)"
      }
      [System.Windows.Forms.MessageBox]::Show(
        "KẾT QUẢ THI ICDL / MOS: $($r.totalScore) / 10 điểm`r`n$($r.summary)`r`n`r`n" + ($details -join "`r`n"),
        "Báo cáo Chấm điểm Tự động - OfficeEdu VN",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Information
      ) | Out-Null
      $form.Close()
    } else {
      # Move to next question automatically like Skillsbox "Answer" button
      if ($script:currentIdx -lt ($tasks.Count - 1)) {
        $script:currentIdx++
        Refresh-QuestionUI
      }
    }
  } catch {
    $errMsg = $_.Exception.Message
    try {
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $errJson = $reader.ReadToEnd() | ConvertFrom-Json
      if ($errJson.error) { $errMsg = $errJson.error }
    } catch {}
    $lblScorePill.ForeColor = $failColor
    $lblScorePill.Text = "Hãy nhấn Ctrl+S trong Office rồi thử lại!"
    [System.Windows.Forms.MessageBox]::Show($errMsg, "Thông báo OfficeEdu VN", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning) | Out-Null
  }
}

$btnAnswer.Add_Click({ Invoke-SkillsboxGrade $false })
$btnEndTest.Add_Click({
  $confirm = [System.Windows.Forms.MessageBox]::Show(
    "Bạn có chắc muốn Kết thúc bài thi và Chấm điểm chính thức ngay bây giờ?",
    "Kết thúc bài thi - OfficeEdu VN",
    [System.Windows.Forms.MessageBoxButtons]::YesNo,
    [System.Windows.Forms.MessageBoxIcon]::Question
  )
  if ($confirm -eq [System.Windows.Forms.DialogResult]::Yes) {
    Invoke-SkillsboxGrade $true
  }
})

# Timer: countdown + file save tracking + initial auto-snap of Office window once it finishes opening
$script:initialMtime = [double]$cfg.initialModifiedMs
$script:snapAttempts = 0
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 1000
$timer.Add_Tick({
  if (-not $script:paused -and $script:secondsLeft -gt 0) {
    $script:secondsLeft--
  }
  $mm = [Math]::Floor($script:secondsLeft / 60).ToString("00")
  $ss = ($script:secondsLeft % 60).ToString("00")
  $lblTimer.Text = "$mm`:$ss"

  # Auto-snap Office window cleanly below the Skillsbox Top Bar during first 8 seconds
  if ($script:snapAttempts -lt 8) {
    $script:snapAttempts++
    if ($script:snapAttempts -ge 2) {
      if (Snap-OfficeWindow) { $script:snapAttempts = 99 }
    }
  }

  if (Test-Path $cfg.filePath) {
    $fi = Get-Item $cfg.filePath
    $mtimeMs = ([DateTimeOffset]$fi.LastWriteTimeUtc).ToUnixTimeMilliseconds()
    if ($mtimeMs -gt ($script:initialMtime + 800)) {
      $lblSaveStatus.ForeColor = $passColor
      $lblSaveStatus.Text = "✓ Đã lưu tệp lúc $($fi.LastWriteTime.ToString('HH:mm:ss'))"
    }
  }
})
$timer.Start()

$form.Add_Shown({
  $form.Activate()
  Snap-OfficeWindow | Out-Null
})

Refresh-QuestionUI
[void]$form.ShowDialog()
