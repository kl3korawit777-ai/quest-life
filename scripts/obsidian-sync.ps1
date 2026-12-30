# เก็บรายงานสรุปของ Stella ลง Obsidian (<vault>\Quest Life\Stella\yyyy-MM-dd.md)
#   ติดตั้ง:   powershell -ExecutionPolicy Bypass -File scripts\obsidian-sync.ps1 -Setup
#   เลิกใช้:   powershell -ExecutionPolicy Bypass -File scripts\obsidian-sync.ps1 -Uninstall
# token เก็บแบบเข้ารหัสด้วย DPAPI (อ่านได้เฉพาะบัญชี Windows นี้) ไม่อยู่ใน repo
param(
  [switch]$Setup,
  [switch]$Uninstall,
  [string]$ConfigDir = (Join-Path $env:USERPROFILE '.quest-life'),
  [string]$Url = 'https://cbkrgeinygjocywxmmjy.supabase.co/functions/v1/export'
)
$ErrorActionPreference = 'Stop'
$taskName = 'QuestLife Obsidian Sync'
$configPath = Join-Path $ConfigDir 'obsidian.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ข้อความจาก AI เชื่อไม่ได้: กันลิงก์/รูปที่โหลดเอง, HTML และบล็อกโค้ดที่ปลั๊กอินอาจรัน
function ConvertTo-SafeText([string]$text) {
  $t = $text -replace '\[', '(' -replace '\]', ')' -replace '<', '‹' -replace '>', '›' -replace '`', "'" -replace '~~~', '---'
  return $t -replace '(?i)\b(https?|obsidian|file)://', '$1: //'
}

function Sync-Reports {
  $config = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not (Test-Path -LiteralPath $config.vault)) { throw "ไม่พบ vault: $($config.vault)" }
  $secure = ConvertTo-SecureString $config.token
  $token = (New-Object System.Net.NetworkCredential('', $secure)).Password
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $data = Invoke-RestMethod -Uri $Url -Headers @{ 'x-export-token' = $token } -TimeoutSec 60
  $dir = Join-Path $config.vault 'Quest Life\Stella'
  [void][IO.Directory]::CreateDirectory($dir)
  $labels = @{ add = 'เพิ่มเควส'; pause = 'ปิดเควส'; adjust = 'ปรับเควส' }
  $written = 0
  foreach ($r in @($data.reports)) {
    if ($r.day -notmatch '^\d{4}-\d{2}-\d{2}$') { continue }
    $path = Join-Path $dir "$($r.day).md"
    $stamp = [DateTimeOffset]::Parse([string]$r.created_at, [Globalization.CultureInfo]::InvariantCulture).ToLocalTime()
    $mark = "<!-- stella $($stamp.ToUniversalTime().ToString('yyyyMMddHHmmss')) -->"
    $old = ''
    if (Test-Path -LiteralPath $path) { $old = [IO.File]::ReadAllText($path, $utf8) }
    if ($old.Contains($mark)) { continue }
    $lines = @($mark, "## สรุปเวลา $($stamp.ToString('HH:mm')) น.", '', (ConvertTo-SafeText $r.summary), '')
    if (@($r.suggestions).Count -gt 0) {
      $lines += '### ข้อเสนอ'
      foreach ($s in @($r.suggestions)) {
        if ($null -eq $s) { continue }
        $name = ''
        if ($s.title) { $name = " $(ConvertTo-SafeText $s.title)" }
        $lines += "- $($labels[[string]$s.action])$name — $(ConvertTo-SafeText ([string]$s.reason))"
      }
      $lines += ''
    }
    # ต่อท้ายเสมอ ไม่เขียนทับสิ่งที่ผู้ใช้แก้เอง
    if (-not $old) { $old = "# Stella $($r.day)`n" }
    [IO.File]::WriteAllText($path, $old + "`n" + ($lines -join "`n"), $utf8)
    $written++
  }
  Write-Output "เขียน $written สรุปลง $dir"
}

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $configPath, (Join-Path $ConfigDir 'obsidian-sync.ps1') -ErrorAction SilentlyContinue
  Write-Output 'เลิกซิงก์แล้ว (โน้ตใน vault ยังอยู่) อย่าลืมกดเพิกถอน token ในหน้าตั้งค่า'
  return
}

if ($Setup) {
  $default = ''
  $obsidian = Join-Path $env:APPDATA 'obsidian\obsidian.json'
  if (Test-Path -LiteralPath $obsidian) {
    $vaults = (Get-Content -LiteralPath $obsidian -Raw -Encoding UTF8 | ConvertFrom-Json).vaults
    $default = @($vaults.PSObject.Properties.Value | Sort-Object ts -Descending)[0].path
  }
  $vault = Read-Host "โฟลเดอร์ vault (Enter = $default)"
  if (-not $vault) { $vault = $default }
  if (-not $vault -or -not (Test-Path -LiteralPath $vault)) { throw "ไม่พบโฟลเดอร์: $vault" }
  $secure = Read-Host 'วาง token จากหน้าตั้งค่า Quest Life' -AsSecureString
  [void][IO.Directory]::CreateDirectory($ConfigDir)
  $json = @{ vault = $vault; token = (ConvertFrom-SecureString $secure) } | ConvertTo-Json
  [IO.File]::WriteAllText($configPath, $json, $utf8)
  Sync-Reports   # ผิดพลาด (เช่น token ผิด) จะหยุดก่อนตั้งงานอัตโนมัติ

  $installed = Join-Path $ConfigDir 'obsidian-sync.ps1'
  Copy-Item -LiteralPath $PSCommandPath -Destination $installed -Force
  # conhost --headless: ไม่ให้หน้าต่างกะพริบทุกรอบ
  $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$installed`""
  $every = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(30) -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650)
  $logon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $every, $logon -Settings $settings -Force | Out-Null
  Write-Output 'ตั้งซิงก์อัตโนมัติทุก 30 นาทีแล้ว'
  return
}

# รอบอัตโนมัติรันแบบซ่อนหน้าต่าง: จดผลล่าสุดไว้ให้ตรวจได้ (ไม่มี token หรือเนื้อหาสรุป)
$logPath = Join-Path $ConfigDir 'sync.log'
try {
  $result = Sync-Reports
  [IO.File]::WriteAllText($logPath, "$(Get-Date -Format 'yyyy-MM-dd HH:mm') สำเร็จ: $result", $utf8)
  Write-Output $result
} catch {
  [IO.File]::WriteAllText($logPath, "$(Get-Date -Format 'yyyy-MM-dd HH:mm') ผิดพลาด: $($_.Exception.Message)", $utf8)
  throw
}
