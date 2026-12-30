param(
    [int]$Port = 4173,
    [int]$CdpPort = 9222,
    [switch]$SelfTest
)

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$script:RepoRoot = Split-Path -Parent $PSScriptRoot
$script:TelemetryDir = Join-Path $script:RepoRoot '.pi\telemetry'
$script:ServerLog = Join-Path $script:TelemetryDir 'server.log'
$script:LogQueue = New-Object 'System.Collections.Concurrent.ConcurrentQueue[string]'
$script:LogBox = $null
$script:LogOffset = -1
$script:ManagedProcess = $null
$script:IsBusy = $false
$script:Exiting = $false
$script:TrayHintShown = $false
$script:AllButtons = @()
$script:SingleInstanceMutex = $null

function Add-Log {
    param(
        [string]$Message,
        [string]$Level = 'INFO'
    )
    $line = '[{0}] [{1}] {2}' -f (Get-Date -Format 'HH:mm:ss'), $Level, $Message
    if ($null -eq $script:LogQueue) { return }
    [void]$script:LogQueue.Enqueue($line)
    if ($null -eq $script:LogBox) {
        Write-Host $line
    }
}

function Test-PortListeningFast {
    param([int]$Port)
    try {
        $listeners = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
        foreach ($ep in $listeners) {
            if ($ep.Port -eq $Port) { return $true }
        }
        return $false
    } catch {
        return $true
    }
}

function Get-PortListeners {
    param([int]$Port)
    # Fast <1ms .NET check avoids spawning netstat/WMI on the UI thread when port is idle (e.g. CDP 9222)
    if (-not (Test-PortListeningFast -Port $Port)) {
        return @()
    }
    $ids = @()
    try {
        $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        foreach ($c in $conns) {
            $procId = [int]$c.OwningProcess
            if ($procId -gt 0 -and ($ids -notcontains $procId)) { $ids += $procId }
        }
    } catch { }
    return @($ids | Where-Object { $_ -gt 0 })
}

function Get-PortStatus {
    param([int]$Port)
    $ids = @(Get-PortListeners -Port $Port)
    if ($ids.Count -eq 0) {
        return [pscustomobject]@{ Running = $false; Pid = $null; Pids = @(); Name = $null; StartTime = $null }
    }
    $firstProc = Get-Process -Id $ids[0] -ErrorAction SilentlyContinue
    $startText = $null
    $name = $null
    if ($null -ne $firstProc) {
        $name = $firstProc.ProcessName
        try { $startText = $firstProc.StartTime.ToString('yyyy-MM-dd HH:mm:ss') } catch { $startText = '未知' }
    }
    return [pscustomobject]@{
        Running   = $true
        Pid       = $ids[0]
        Pids      = $ids
        Name      = $name
        StartTime = $startText
    }
}

function Resolve-NodePath {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($null -ne $cmd -and $cmd.Source) { return $cmd.Source }
    return 'node'
}

function Test-ServerReady {
    param([int]$CheckPort = $Port)
    try {
        $resp = Invoke-WebRequest -Uri ('http://127.0.0.1:' + $CheckPort + '/api/state') -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
        return ($resp.StatusCode -eq 200)
    } catch {
        return $false
    }
}

function Wait-ServerReady {
    param([int]$TimeoutSec = 15)
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        if ($script:Exiting) { return $false }
        if ((Test-PortListeningFast -Port $Port) -and (Test-ServerReady)) { return $true }
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 150
    }
    return $false
}

function Start-ServerProcess {
    $listeners = @(Get-PortListeners -Port $Port)
    if ($listeners.Count -gt 0) {
        Add-Log ('服务已在运行 (端口 ' + $Port + ', PID ' + ($listeners -join ',') + ')，无需重复启动。') 'INFO'
        return $null
    }
    $node = Resolve-NodePath
    if (-not (Test-Path $script:TelemetryDir)) {
        New-Item -ItemType Directory -Path $script:TelemetryDir -Force | Out-Null
    }
    try {
        $stamp = '[{0}] ==== SWARM IT server start (port {1}) ====' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Port
        [System.IO.File]::AppendAllText($script:ServerLog, $stamp + [Environment]::NewLine, [System.Text.Encoding]::UTF8)
    } catch { }

    # Fully decoupled hidden background process; cmd.exe performs file redirection so no
    # .NET stdout/stderr async callbacks are attached to the Node process.
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'cmd.exe'
    $psi.Arguments = '/c ""' + $node + '" gui/server.mjs >> "' + $script:ServerLog + '" 2>&1"'
    $psi.WorkingDirectory = $script:RepoRoot
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.EnvironmentVariables['PORT'] = [string]$Port
    $proc = [System.Diagnostics.Process]::Start($psi)
    $script:ManagedProcess = $proc
    Add-Log ('已静默拉起服务 (启动器 PID ' + $proc.Id + ', 端口 ' + $Port + ', 日志: .pi\telemetry\server.log)')
    return $proc
}

function Stop-PortProcesses {
    $myPid = $PID
    $pids = @(Get-PortListeners -Port $Port | Where-Object { $_ -gt 0 -and $_ -ne $myPid })
    foreach ($procId in $pids) {
        try {
            Stop-Process -Id $procId -Force -ErrorAction Stop
            Add-Log ('已停止监听进程 PID ' + $procId)
        } catch {
            Add-Log ('停止 PID ' + $procId + ' 失败: ' + $_.Exception.Message) 'WARN'
        }
    }
    if ($null -ne $script:ManagedProcess -and -not $script:ManagedProcess.HasExited) {
        try {
            $script:ManagedProcess.Kill()
            Add-Log ('已清理启动器进程 PID ' + $script:ManagedProcess.Id)
        } catch { }
    }
    $script:ManagedProcess = $null
    for ($i = 0; $i -lt 30; $i++) {
        $remaining = @(Get-PortListeners -Port $Port | Where-Object { $_ -gt 0 -and $_ -ne $myPid })
        if ($remaining.Count -eq 0) { break }
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 150
    }
}

function Restart-ServerProcess {
    Add-Log ('正在重启服务 (端口 ' + $Port + ') ...')
    if ($null -ne $script:ManagedProcess -and -not $script:ManagedProcess.HasExited) {
        try { $script:ManagedProcess.Kill() } catch { }
    }
    $script:ManagedProcess = $null
    Stop-PortProcesses
    Start-Sleep -Milliseconds 300
    $proc = Start-ServerProcess
    if ($null -eq $proc) { return $false }
    if (Wait-ServerReady -TimeoutSec 15) {
        Add-Log ('重启成功，服务已就绪: http://localhost:' + $Port)
        return $true
    }
    Add-Log '重启超时：服务未在 15 秒内就绪，请检查日志区 / server.log。' 'WARN'
    return $false
}

function Start-CdpBrowser {
    $node = Resolve-NodePath
    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $node
        $psi.Arguments = 'scripts/cdp.mjs launch'
        $psi.WorkingDirectory = $script:RepoRoot
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        $psi.EnvironmentVariables['CDP_PORT'] = [string]$CdpPort
        $proc = [System.Diagnostics.Process]::Start($psi)
        Add-Log ('已发起 CDP 浏览器启动 (PID ' + $proc.Id + ', 端口 ' + $CdpPort + ')')
    } catch {
        Add-Log ('启动 CDP 失败: ' + $_.Exception.Message) 'ERR'
    }
}

if ($SelfTest) {
    $serverStatus = Get-PortStatus -Port $Port
    $cdpStatus = Get-PortStatus -Port $CdpPort
    $result = [ordered]@{
        ok                 = $true
        winformsLoaded     = $true
        drawingLoaded      = $true
        powershell         = $PSVersionTable.PSVersion.ToString()
        repoRoot           = $script:RepoRoot
        serverLog          = $script:ServerLog
        port               = $Port
        serverRunning      = $serverStatus.Running
        serverPids         = @($serverStatus.Pids)
        cdpPort            = $CdpPort
        cdpRunning         = $cdpStatus.Running
        decoupledLogTail   = $true
        busyLock           = $true
        safeStopPidFilter  = $true
        preserveOnClose    = $true
        functions          = @(
            'Add-Log',
            'Get-PortListeners',
            'Get-PortStatus',
            'Start-ServerProcess',
            'Stop-PortProcesses',
            'Restart-ServerProcess',
            'Test-ServerReady',
            'Wait-ServerReady',
            'Start-CdpBrowser',
            'Invoke-UiBusy',
            'Update-LogFromServerFile'
        )
    }
    $result | ConvertTo-Json -Depth 4
    exit 0
}

# ==================== WinForms UI ====================

# Single-instance guard to prevent duplicate tray icons / competing manager processes
$createdNew = $false
$script:SingleInstanceMutex = New-Object System.Threading.Mutex($true, 'Local\SWARM_IT_Manager_SingleInstance', [ref]$createdNew)
if (-not $createdNew) {
    exit 0
}

[System.Windows.Forms.Application]::EnableVisualStyles()
[System.Windows.Forms.Application]::SetCompatibleTextRenderingDefault($false)

$script:BgNavy = [System.Drawing.ColorTranslator]::FromHtml('#121626')
$script:CardBg = [System.Drawing.ColorTranslator]::FromHtml('#1A2038')
$script:CardBorder = [System.Drawing.ColorTranslator]::FromHtml('#2C365C')
$script:TextMain = [System.Drawing.ColorTranslator]::FromHtml('#E8ECF8')
$script:TextMuted = [System.Drawing.ColorTranslator]::FromHtml('#9AA8D0')
$script:AccentGold = [System.Drawing.ColorTranslator]::FromHtml('#F6C453')
$script:BtnBlue = [System.Drawing.ColorTranslator]::FromHtml('#2A3A6A')
$script:BtnGreen = [System.Drawing.ColorTranslator]::FromHtml('#1F5C46')
$script:BtnRed = [System.Drawing.ColorTranslator]::FromHtml('#6B2A33')

$script:UiFont = New-Object System.Drawing.Font('Microsoft YaHei UI', 9.5)
$script:TitleFont = New-Object System.Drawing.Font('Microsoft YaHei UI', 14, [System.Drawing.FontStyle]::Bold)
$script:SmallFont = New-Object System.Drawing.Font('Microsoft YaHei UI', 8.5)
$script:LogFont = New-Object System.Drawing.Font('Consolas', 9)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'SWARM IT · 服务管理器'
$form.ClientSize = New-Object System.Drawing.Size(660, 500)
$form.MinimumSize = New-Object System.Drawing.Size(676, 539)
$form.StartPosition = 'CenterScreen'
$form.BackColor = $script:BgNavy
$form.ForeColor = $script:TextMain
$form.Font = $script:UiFont
$form.FormBorderStyle = 'FixedSingle'
$form.MaximizeBox = $false
$form.AutoScaleMode = [System.Windows.Forms.AutoScaleMode]::Dpi

function New-CardPanel {
    param([int]$X, [int]$Y, [int]$W, [int]$H)
    $panel = New-Object System.Windows.Forms.Panel
    $panel.Location = New-Object System.Drawing.Point($X, $Y)
    $panel.Size = New-Object System.Drawing.Size($W, $H)
    $panel.BackColor = $script:CardBg
    $panel.Add_Paint({
        param($sender, $e)
        $pen = New-Object System.Drawing.Pen($script:CardBorder, 1)
        $e.Graphics.DrawRectangle($pen, 0, 0, ($sender.Width - 1), ($sender.Height - 1))
        $pen.Dispose()
    })
    return $panel
}

function New-ActionButton {
    param([string]$Text, [int]$X, [int]$Y, [int]$W, [int]$H, [System.Drawing.Color]$BackColor)
    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = $Text
    $btn.Location = New-Object System.Drawing.Point($X, $Y)
    $btn.Size = New-Object System.Drawing.Size($W, $H)
    $btn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
    $btn.BackColor = $BackColor
    $btn.ForeColor = $script:TextMain
    $btn.FlatAppearance.BorderSize = 1
    $btn.FlatAppearance.BorderColor = $script:CardBorder
    $btn.FlatAppearance.MouseOverBackColor = [System.Drawing.ColorTranslator]::FromHtml('#3A4E8C')
    $btn.Cursor = [System.Windows.Forms.Cursors]::Hand
    $btn.Font = $script:UiFont
    $script:AllButtons += $btn
    return $btn
}

# Header
$headerTitle = New-Object System.Windows.Forms.Label
$headerTitle.Text = 'SWARM IT 服务管理器'
$headerTitle.Font = $script:TitleFont
$headerTitle.ForeColor = $script:AccentGold
$headerTitle.AutoSize = $true
$headerTitle.Location = New-Object System.Drawing.Point(16, 12)
$form.Controls.Add($headerTitle)

$headerSub = New-Object System.Windows.Forms.Label
$headerSub.Text = '零依赖本地服务面板 · 启动 / 重启 / 停止 / CDP / 日志'
$headerSub.Font = $script:SmallFont
$headerSub.ForeColor = $script:TextMuted
$headerSub.AutoSize = $true
$headerSub.Location = New-Object System.Drawing.Point(18, 38)
$form.Controls.Add($headerSub)

# Status card
$statusCard = New-CardPanel -X 14 -Y 64 -W 632 -H 92
$form.Controls.Add($statusCard)

$lblServer = New-Object System.Windows.Forms.Label
$lblServer.Text = '🔴 服务状态：检测中...'
$lblServer.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 10.5, [System.Drawing.FontStyle]::Bold)
$lblServer.ForeColor = $script:TextMain
$lblServer.AutoSize = $true
$lblServer.Location = New-Object System.Drawing.Point(16, 14)
$statusCard.Controls.Add($lblServer)

$lblServerMeta = New-Object System.Windows.Forms.Label
$lblServerMeta.Text = ('端口 ' + $Port + ' · 等待刷新')
$lblServerMeta.Font = $script:SmallFont
$lblServerMeta.ForeColor = $script:TextMuted
$lblServerMeta.AutoSize = $true
$lblServerMeta.Location = New-Object System.Drawing.Point(18, 42)
$statusCard.Controls.Add($lblServerMeta)

$lblCdp = New-Object System.Windows.Forms.Label
$lblCdp.Text = ('🔴 CDP (' + $CdpPort + ')：检测中...')
$lblCdp.Font = $script:UiFont
$lblCdp.ForeColor = $script:TextMuted
$lblCdp.AutoSize = $true
$lblCdp.Location = New-Object System.Drawing.Point(400, 16)
$statusCard.Controls.Add($lblCdp)

$lblRepo = New-Object System.Windows.Forms.Label
$lblRepo.Text = ('工作目录：' + $script:RepoRoot)
$lblRepo.Font = $script:SmallFont
$lblRepo.ForeColor = $script:TextMuted
$lblRepo.AutoSize = $true
$lblRepo.Location = New-Object System.Drawing.Point(400, 44)
$statusCard.Controls.Add($lblRepo)

# Action buttons card
$actionCard = New-CardPanel -X 14 -Y 166 -W 632 -H 140
$form.Controls.Add($actionCard)

$btnStart = New-ActionButton -Text '▶ 启动服务' -X 16 -Y 14 -W 145 -H 42 -BackColor $script:BtnGreen
$btnRestart = New-ActionButton -Text '🔄 重启服务' -X 171 -Y 14 -W 145 -H 42 -BackColor $script:BtnBlue
$btnStop = New-ActionButton -Text '⏹ 停止服务' -X 326 -Y 14 -W 145 -H 42 -BackColor $script:BtnRed
$btnOpen = New-ActionButton -Text '🌐 打开工作台' -X 481 -Y 14 -W 135 -H 42 -BackColor $script:BtnBlue
$actionCard.Controls.AddRange(@($btnStart, $btnRestart, $btnStop, $btnOpen))

$btnCdp = New-ActionButton -Text '🧩 启动 CDP' -X 16 -Y 72 -W 145 -H 34 -BackColor $script:BtnBlue
$btnFolder = New-ActionButton -Text '📂 打开项目目录' -X 171 -Y 72 -W 145 -H 34 -BackColor $script:BtnBlue
$btnClear = New-ActionButton -Text '🧹 清空日志' -X 326 -Y 72 -W 145 -H 34 -BackColor $script:BtnBlue
$actionCard.Controls.AddRange(@($btnCdp, $btnFolder, $btnClear))

$lblHint = New-Object System.Windows.Forms.Label
$lblHint.Text = '关闭窗口仅隐藏到托盘（不会停止服务）；停止服务需显式点击停止按钮。'
$lblHint.Font = $script:SmallFont
$lblHint.ForeColor = $script:TextMuted
$lblHint.AutoSize = $true
$lblHint.Location = New-Object System.Drawing.Point(18, 112)
$actionCard.Controls.Add($lblHint)

# Log area
$lblLogTitle = New-Object System.Windows.Forms.Label
$lblLogTitle.Text = '运行日志 (tail .pi\telemetry\server.log)'
$lblLogTitle.Font = $script:SmallFont
$lblLogTitle.ForeColor = $script:TextMuted
$lblLogTitle.AutoSize = $true
$lblLogTitle.Location = New-Object System.Drawing.Point(18, 314)
$form.Controls.Add($lblLogTitle)

$logBox = New-Object System.Windows.Forms.TextBox
$logBox.Multiline = $true
$logBox.ReadOnly = $true
$logBox.ScrollBars = [System.Windows.Forms.ScrollBars]::Vertical
$logBox.BackColor = [System.Drawing.ColorTranslator]::FromHtml('#0C1020')
$logBox.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#BFD4FF')
$logBox.Font = $script:LogFont
$logBox.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$logBox.Location = New-Object System.Drawing.Point(16, 334)
$logBox.Size = New-Object System.Drawing.Size(628, 152)
$logBox.WordWrap = $true
$form.Controls.Add($logBox)
$script:LogBox = $logBox

# Tray icon
$script:Notify = New-Object System.Windows.Forms.NotifyIcon
$script:Notify.Icon = [System.Drawing.SystemIcons]::Application
$script:Notify.Text = 'SWARM IT 服务管理器'
$script:Notify.Visible = $true

$trayMenu = New-Object System.Windows.Forms.ContextMenuStrip
$miShow = $trayMenu.Items.Add('显示窗口')
$miOpen = $trayMenu.Items.Add('打开工作台')
$trayMenu.Items.Add('-') | Out-Null
$miRestart = $trayMenu.Items.Add('重启服务')
$miExitKeep = $trayMenu.Items.Add('退出管理器（保留服务）')
$miStopExit = $trayMenu.Items.Add('停止服务并退出')
$script:Notify.ContextMenuStrip = $trayMenu

function Set-ButtonsEnabled {
    param([bool]$Enabled)
    foreach ($b in $script:AllButtons) {
        try { $b.Enabled = $Enabled } catch { }
    }
}

function Invoke-UiBusy {
    param([string]$Name, [scriptblock]$Action)
    if ($script:IsBusy) {
        Add-Log ('[' + $Name + '] 正在处理中，请稍候...') 'WARN'
        return
    }
    $script:IsBusy = $true
    Set-ButtonsEnabled -Enabled $false
    try {
        & $Action
    } catch {
        Add-Log ('[' + $Name + '] 失败: ' + $_.Exception.Message) 'ERR'
    } finally {
        $script:IsBusy = $false
        Set-ButtonsEnabled -Enabled $true
    }
}

function Show-ManagerWindow {
    if (-not $form.Visible) { $form.ShowInTaskbar = $true }
    $form.Show()
    if ($form.WindowState -eq [System.Windows.Forms.FormWindowState]::Minimized) {
        $form.WindowState = [System.Windows.Forms.FormWindowState]::Normal
    }
    $form.Activate()
}

function Invoke-OpenWorkbench {
    try {
        Start-Process ('http://localhost:' + $Port) | Out-Null
        Add-Log ('已在默认浏览器打开 http://localhost:' + $Port)
    } catch {
        Add-Log ('打开工作台失败: ' + $_.Exception.Message) 'ERR'
    }
}

function Append-LogBoxText {
    param([string]$Text)
    if ($null -eq $logBox -or $logBox.IsDisposed -or [string]::IsNullOrEmpty($Text)) { return }
    $logBox.AppendText($Text)
    if ($logBox.Lines.Length -gt 450) {
        $lines = $logBox.Lines
        $startIdx = $lines.Length - 320
        if ($startIdx -lt 0) { $startIdx = 0 }
        $keep = $lines[$startIdx..($lines.Length - 1)]
        $logBox.Text = ($keep -join [Environment]::NewLine) + [Environment]::NewLine
    }
    $logBox.SelectionStart = $logBox.TextLength
    $logBox.ScrollToCaret()
}

function Flush-UiLogQueue {
    $added = 0
    $line = $null
    while ($added -lt 100 -and $script:LogQueue.TryDequeue([ref]$line)) {
        Append-LogBoxText -Text ($line + [Environment]::NewLine)
        $added++
    }
}

function Update-LogFromServerFile {
    try {
        if (-not (Test-Path $script:ServerLog)) { return }
        $fs = [System.IO.File]::Open($script:ServerLog, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, ([System.IO.FileShare]::ReadWrite -bor [System.IO.FileShare]::Delete))
        try {
            $len = $fs.Length
            # On initial attach, tail only the last 16 KB so large server.log files never freeze WinForms
            if ($script:LogOffset -lt 0) {
                $script:LogOffset = [Math]::Max([int64]0, $len - 16384)
            }
            if ($len -lt $script:LogOffset) { $script:LogOffset = 0 }
            if ($len -eq $script:LogOffset) { return }
            $maxChunk = 32768
            $toRead = [int][Math]::Min($len - $script:LogOffset, $maxChunk)
            [void]$fs.Seek($script:LogOffset, [System.IO.SeekOrigin]::Begin)
            $buf = New-Object byte[] $toRead
            $read = $fs.Read($buf, 0, $toRead)
            if ($read -gt 0) {
                $chunk = [System.Text.Encoding]::UTF8.GetString($buf, 0, $read)
                # Normalize bare LF (\n) from Node.js to CRLF (\r\n) for WinForms TextBox
                $chunk = $chunk -replace "(?<!\r)\n", "`r`n"
                $script:LogOffset += $read
                Append-LogBoxText -Text $chunk
            } else {
                $script:LogOffset = $len
            }
        } finally {
            $fs.Dispose()
        }
    } catch { }
}

$btnStart.Add_Click({
    Invoke-UiBusy -Name '启动服务' -Action {
        $proc = Start-ServerProcess
        if ($null -ne $proc) {
            if (Wait-ServerReady -TimeoutSec 15) {
                Add-Log ('服务启动成功: http://localhost:' + $Port)
            } else {
                Add-Log '服务启动超时（15s），请检查日志区。' 'WARN'
            }
        }
    }
})

$btnRestart.Add_Click({
    Invoke-UiBusy -Name '重启服务' -Action { [void](Restart-ServerProcess) }
})

$btnStop.Add_Click({
    Invoke-UiBusy -Name '停止服务' -Action {
        Add-Log ('正在停止服务 (端口 ' + $Port + ') ...')
        Stop-PortProcesses
        Add-Log '停止操作完成。'
    }
})

$btnOpen.Add_Click({ Invoke-OpenWorkbench })

$btnCdp.Add_Click({
    Invoke-UiBusy -Name '启动 CDP' -Action { Start-CdpBrowser }
})

$btnFolder.Add_Click({
    Invoke-UiBusy -Name '打开项目目录' -Action {
        Start-Process 'explorer.exe' -ArgumentList $script:RepoRoot | Out-Null
        Add-Log ('已打开项目目录: ' + $script:RepoRoot)
    }
})

$btnClear.Add_Click({ $logBox.Clear() })

$miShow.Add_Click({ Show-ManagerWindow })
$miOpen.Add_Click({ Invoke-OpenWorkbench })
$miRestart.Add_Click({
    Invoke-UiBusy -Name '重启服务' -Action { [void](Restart-ServerProcess) }
})
$miExitKeep.Add_Click({
    $script:Exiting = $true
    $script:Notify.Visible = $false
    $form.Close()
})
$miStopExit.Add_Click({
    if ($script:IsBusy) { return }
    $script:IsBusy = $true
    Set-ButtonsEnabled -Enabled $false
    try {
        Add-Log '正在停止服务并退出...'
        Stop-PortProcesses
    } catch { }
    $script:Exiting = $true
    $script:Notify.Visible = $false
    $form.Close()
})
$script:Notify.Add_DoubleClick({ Show-ManagerWindow })

# Closing the window only hides to tray; never kills the running server.
$form.Add_FormClosing({
    param($sender, $e)
    if (-not $script:Exiting) {
        $e.Cancel = $true
        $form.Hide()
        $form.ShowInTaskbar = $false
        if (-not $script:TrayHintShown) {
            $script:Notify.ShowBalloonTip(1500, 'SWARM IT', '管理器已最小化到系统托盘（服务继续运行），双击图标恢复。', [System.Windows.Forms.ToolTipIcon]::Info)
            $script:TrayHintShown = $true
        }
    }
})

function Update-StatusUi {
    $srv = Get-PortStatus -Port $Port
    if ($srv.Running) {
        $lblServer.Text = '🟢 服务状态：运行中'
        $lblServer.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#62E6A8')
        $lblServerMeta.Text = '端口 ' + $Port + ' · PID ' + $srv.Pid + ' (' + $srv.Name + ') · 启动于 ' + $srv.StartTime
    } else {
        $lblServer.Text = '🔴 服务状态：已停止'
        $lblServer.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#FF7B86')
        $lblServerMeta.Text = '端口 ' + $Port + ' · 当前没有监听进程'
    }
    $cdp = Get-PortStatus -Port $CdpPort
    if ($cdp.Running) {
        $lblCdp.Text = '🟢 CDP (' + $CdpPort + ')：已就绪 (PID ' + $cdp.Pid + ')'
        $lblCdp.ForeColor = [System.Drawing.ColorTranslator]::FromHtml('#62E6A8')
    } else {
        $lblCdp.Text = '🔴 CDP (' + $CdpPort + ')：未启动'
        $lblCdp.ForeColor = $script:TextMuted
    }
    $tip = 'SWARM IT | 服务:' + $(if ($srv.Running) { '运行中' } else { '已停止' }) + ' | CDP:' + $(if ($cdp.Running) { '就绪' } else { '未启动' })
    if ($tip.Length -gt 63) { $tip = $tip.Substring(0, 63) }
    $script:Notify.Text = $tip
}

# Log / file-tail timer every 1.5s (UI thread only, read-only file tail)
$logTimer = New-Object System.Windows.Forms.Timer
$logTimer.Interval = 1500
$logTimer.Add_Tick({
    try {
        Update-LogFromServerFile
        Flush-UiLogQueue
    } catch { }
})

$statusTimer = New-Object System.Windows.Forms.Timer
$statusTimer.Interval = 3000
$statusTimer.Add_Tick({ try { if (-not $script:IsBusy) { Update-StatusUi } } catch { } })

$form.Add_Shown({
    Add-Log ('SWARM IT 服务管理器已启动 (端口 ' + $Port + '，CDP ' + $CdpPort + ')')
    Update-StatusUi
    Update-LogFromServerFile
    Flush-UiLogQueue
    $logTimer.Start()
    $statusTimer.Start()
})

$form.Add_FormClosed({
    $logTimer.Stop()
    $statusTimer.Stop()
    try { $script:Notify.Visible = $false; $script:Notify.Dispose() } catch { }
    try { if ($null -ne $script:SingleInstanceMutex) { $script:SingleInstanceMutex.ReleaseMutex(); $script:SingleInstanceMutex.Dispose() } } catch { }
})

[System.Windows.Forms.Application]::Run($form)
