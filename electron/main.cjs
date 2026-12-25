const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, shell, dialog, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('node:crypto');
const { execFile, spawn } = require('child_process');
const { board: BOARD_RATIO, presets: WALLPAPER_PRESETS } = require('./wallpaper-presets.json');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let bottomTimer = null;
let win32Helper = null;

const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';

const DEFAULT_WALLPAPER_ID = 'miku';
let activeWallpaperId = DEFAULT_WALLPAPER_ID;

function getWallpaperPath(wallpaperId) {
  const filename = WALLPAPER_PRESETS[wallpaperId].file;
  const candidates = [
    path.join(process.resourcesPath || '', 'wallpaper', filename),
    path.join(__dirname, '..', 'wallpaper', filename),
    path.join(process.cwd(), 'wallpaper', filename),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return candidates[1];
}

function clampRatio(r) {
  const width = Math.max(0.32, Math.min(0.96, Number(r?.width) || BOARD_RATIO.width));
  const height = Math.max(0.38, Math.min(0.96, Number(r?.height) || BOARD_RATIO.height));
  const left = Math.max(0, Math.min(1 - width, typeof r?.left === 'number' ? r.left : BOARD_RATIO.left));
  const top = Math.max(0, Math.min(1 - height, typeof r?.top === 'number' ? r.top : BOARD_RATIO.top));
  return { left, top, width, height };
}

function getWorkAreaForDisplay(display) {
  const d = display || screen.getPrimaryDisplay();
  return d.workArea || d.bounds;
}

function ratioToBounds(ratio, display) {
  const r = clampRatio(ratio);
  const wa = getWorkAreaForDisplay(display);
  const width = Math.max(620, Math.round(wa.width * r.width));
  const height = Math.max(460, Math.round(wa.height * r.height));
  const x = Math.round(wa.x + Math.max(0, Math.min(wa.width - width, wa.width * r.left)));
  const y = Math.round(wa.y + Math.max(0, Math.min(wa.height - height, wa.height * r.top)));
  return { x, y, width, height };
}

function boundsToRatio(bounds, display) {
  const wa = getWorkAreaForDisplay(display || screen.getDisplayMatching(bounds));
  if (!wa.width || !wa.height) return { ...BOARD_RATIO };
  return clampRatio({
    left: (bounds.x - wa.x) / wa.width,
    top: (bounds.y - wa.y) / wa.height,
    width: bounds.width / wa.width,
    height: bounds.height / wa.height,
  });
}

function getWidgetBounds(display) {
  const wa = getWorkAreaForDisplay(display);
  const widgetW = Math.max(336, Math.min(430, Math.round(wa.width * 0.22)));
  const widgetH = Math.max(480, Math.min(680, Math.round(wa.height * 0.66)));
  const margin = Math.max(16, Math.round(wa.width * 0.015));
  return {
    x: wa.x + wa.width - widgetW - margin,
    y: wa.y + Math.max(20, Math.round(wa.height * 0.03)),
    width: widgetW,
    height: widgetH,
  };
}

function getBoardBounds(display) {
  return ratioToBounds(BOARD_RATIO, display);
}

function applyResponsiveZoom() {
  if (!mainWindow || mainWindow.isDestroyed() || windowState.widgetMode) return;
  const { width } = mainWindow.getBounds();
  // Baseline comfortable design width is ~1080px; gently scale up on 24"+ / 2K / 4K screens so typography stays balanced
  const factor = width > 1180 ? Math.min(1.22, Number((width / 1120).toFixed(2))) : 1;
  mainWindow.webContents.setZoomFactor(factor);
}

function getDataFilePath() {
  return path.join(app.getPath('userData'), 'papercal-data.json');
}

function getDataBackupPath() {
  return path.join(app.getPath('userData'), 'papercal-data.backup.json');
}

function validateAppData(data) {
  if (!data || !Array.isArray(data.lists) || !Array.isArray(data.tasks) ||
      (data.diaries != null && (typeof data.diaries !== 'object' || Array.isArray(data.diaries)))) {
    throw new Error('日记日数据格式错误');
  }
  return data;
}

function loadStoredAppData() {
  let readError;
  for (const filePath of [getDataFilePath(), getDataBackupPath()]) {
    try {
      const contents = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
      return validateAppData(JSON.parse(contents));
    } catch (error) {
      if (error.code !== 'ENOENT') readError ??= error;
    }
  }
  if (readError) throw new Error('无法读取日记日数据', { cause: readError });
  return null;
}

function writeAppDataAtomically(filePath, contents) {
  const pendingPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(pendingPath, contents, { encoding: 'utf-8', flag: 'wx', flush: true });
    fs.renameSync(pendingPath, filePath);
  } finally {
    if (fs.existsSync(pendingPath)) fs.unlinkSync(pendingPath);
  }
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'papercal-window.json');
}

function loadWindowState() {
  try {
    const p = getWindowStatePath();
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    }
  } catch (e) {
    console.error('Failed to load window state:', e);
  }
  const board = getBoardBounds();
  return {
    ...board,
    alwaysOnTop: false,
    layerMode: 'desktop',
    opacity: 0.94,
    widgetMode: false,
    locked: false,
  };
}

function saveWindowState(state) {
  try {
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(state, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save window state:', e);
  }
}

let savedNormalBounds = null;
let savedNormalRatio = { ...BOARD_RATIO };
let isAdaptingDisplay = false;
let windowState = {
  alwaysOnTop: false,
  layerMode: 'desktop',
  opacity: 0.94,
  widgetMode: false,
  locked: false,
};

/**
 * Persistent system-level Win32 helper process for true desktop embedding (DesktopCal-grade):
 * - Finds the true desktop shell host (Progman / WorkerW owning SHELLDLL_DefView) so Win+D never hides the calendar
 * - Applies WS_EX_TOOLWINDOW & strips WS_EX_APPWINDOW in desktop mode (excluded from Alt+Tab & taskbar Z-promotion)
 * - Uses OS-level SetWinEventHook (EVENT_SYSTEM_FOREGROUND / MINIMIZEEND) + smart 50ms Z-order verifier
 *   so the calendar stays strictly at HWND_BOTTOM behind all apps with zero flicker while remaining fully interactive
 */
function ensureWin32Helper() {
  if (win32Helper && !win32Helper.killed) return win32Helper;
  const psInit = `
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Threading;
public class DesktopEmbed {
  private static long _keepBottomHwnd = 0;
  private static Thread _guardThread = null;
  private static Thread _hookThread = null;
  private static WinEventDelegate _winEventProc = null;

  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  public delegate void WinEventDelegate(IntPtr hWinEventHook, uint eventType, IntPtr hwnd, int idObject, int idChild, uint dwEventThread, uint dwmsEventTime);

  public const int GWLP_HWNDPARENT = -8;
  public const int GWL_STYLE = -16;
  public const int GWL_EXSTYLE = -20;
  public const long WS_CAPTION = 0x00C00000;
  public const long WS_THICKFRAME = 0x00040000;
  public const long WS_EX_TOOLWINDOW = 0x00000080;
  public const long WS_EX_APPWINDOW = 0x00040000;
  public const int DWMWA_NCRENDERING_POLICY = 2;
  public const int DWMWA_ALLOW_NCPAINT = 4;
  public const int DWMNCRP_DISABLED = 1;
  public const uint SWP_NOSIZE = 0x0001;
  public const uint SWP_NOMOVE = 0x0002;
  public const uint SWP_NOZORDER = 0x0004;
  public const uint SWP_NOACTIVATE = 0x0010;
  public const uint SWP_FRAMECHANGED = 0x0020;
  public const uint SWP_NOSENDCHANGING = 0x0400;
  public const uint GW_HWNDNEXT = 2;
  public const uint EVENT_SYSTEM_FOREGROUND = 0x0003;
  public const uint EVENT_SYSTEM_MINIMIZEEND = 0x0017;
  public const uint WINEVENT_OUTOFCONTEXT = 0x0000;

  [StructLayout(LayoutKind.Sequential)]
  public struct MSG {
    public IntPtr hwnd;
    public uint message;
    public UIntPtr wParam;
    public IntPtr lParam;
    public uint time;
    public int pt_x;
    public int pt_y;
  }

  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string lpClassName, string lpWindowName);

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int maxCount);

  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")]
  public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
  public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);

  [DllImport("user32.dll")]
  public static extern IntPtr SetWinEventHook(uint eventMin, uint eventMax, IntPtr hmodWinEventProc, WinEventDelegate lpfnWinEventProc, uint idProcess, uint idThread, uint dwFlags);

  [DllImport("user32.dll")]
  public static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

  [DllImport("dwmapi.dll")]
  public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

  private static string GetClass(IntPtr h) {
    var sb = new StringBuilder(64);
    GetClassName(h, sb, 64);
    return sb.ToString();
  }

  private static IntPtr FindDesktopHost() {
    IntPtr progman = FindWindow("Progman", null);
    if (progman != IntPtr.Zero && FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) {
      return progman;
    }
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) {
        found = h;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found != IntPtr.Zero ? found : progman;
  }

  private static bool IsDesktopClass(string cls) {
    return cls == "Progman" || cls == "WorkerW" || cls == "SHELLDLL_DefView" || cls == "SysListView32" || cls == "EdgeUiInputTopWndClass" || cls == "Shell_TrayWnd";
  }

  private static bool NeedsBottomPush(IntPtr hwnd) {
    IntPtr next = GetWindow(hwnd, GW_HWNDNEXT);
    int steps = 0;
    while (next != IntPtr.Zero && steps < 48) {
      steps++;
      if (IsWindowVisible(next)) {
        string cls = GetClass(next);
        if (!IsDesktopClass(cls) && cls.Length > 0) {
          return true;
        }
      }
      next = GetWindow(next, GW_HWNDNEXT);
    }
    return false;
  }

  private static void EnforceBottom(IntPtr hwnd) {
    SetWindowPos(hwnd, new IntPtr(1), 0, 0, 0, 0,
      SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOSENDCHANGING);
  }

  private static void EnsureGuard() {
    if (_hookThread == null) {
      _hookThread = new Thread(() => {
        _winEventProc = (hook, evt, evHwnd, idObj, idChild, thread, time) => {
          long h = Interlocked.Read(ref _keepBottomHwnd);
          if (h != 0) {
            EnforceBottom(new IntPtr(h));
          }
        };
        SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, IntPtr.Zero, _winEventProc, 0, 0, WINEVENT_OUTOFCONTEXT);
        SetWinEventHook(EVENT_SYSTEM_MINIMIZEEND, EVENT_SYSTEM_MINIMIZEEND, IntPtr.Zero, _winEventProc, 0, 0, WINEVENT_OUTOFCONTEXT);
        MSG msg;
        while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {}
      });
      _hookThread.IsBackground = true;
      _hookThread.Start();
    }
    if (_guardThread == null) {
      _guardThread = new Thread(() => {
        while (true) {
          Thread.Sleep(55);
          long h = Interlocked.Read(ref _keepBottomHwnd);
          if (h != 0) {
            IntPtr hwnd = new IntPtr(h);
            if (NeedsBottomPush(hwnd)) {
              EnforceBottom(hwnd);
            }
          }
        }
      });
      _guardThread.IsBackground = true;
      _guardThread.Start();
    }
  }

  public static void DisableNativeFrame(long hwndVal) {
    IntPtr hwnd = new IntPtr(hwndVal);
    int policy = DWMNCRP_DISABLED;
    int no = 0;
    DwmSetWindowAttribute(hwnd, DWMWA_NCRENDERING_POLICY, ref policy, sizeof(int));
    DwmSetWindowAttribute(hwnd, DWMWA_ALLOW_NCPAINT, ref no, sizeof(int));

    long style = GetWindowLongPtr(hwnd, GWL_STYLE).ToInt64();
    long frameless = style & ~(WS_CAPTION | WS_THICKFRAME);
    if (style != frameless) {
      SetWindowLongPtr(hwnd, GWL_STYLE, new IntPtr(frameless));
      SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
    }
  }

  public static void AttachDesktop(long hwndVal) {
    EnsureGuard();
    Interlocked.Exchange(ref _keepBottomHwnd, hwndVal);
    IntPtr hwnd = new IntPtr(hwndVal);
    IntPtr host = FindDesktopHost();
    if (host != IntPtr.Zero && GetWindowLongPtr(hwnd, GWLP_HWNDPARENT) != host) {
      SetWindowLongPtr(hwnd, GWLP_HWNDPARENT, host);
    }
    long ex = GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
    long nextEx = (ex | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;
    if (ex != nextEx) {
      SetWindowLongPtr(hwnd, GWL_EXSTYLE, new IntPtr(nextEx));
    }
    DisableNativeFrame(hwndVal);
    EnforceBottom(hwnd);
  }

  public static void DetachDesktop(long hwndVal) {
    Interlocked.Exchange(ref _keepBottomHwnd, 0);
    IntPtr hwnd = new IntPtr(hwndVal);
    if (GetWindowLongPtr(hwnd, GWLP_HWNDPARENT) != IntPtr.Zero) {
      SetWindowLongPtr(hwnd, GWLP_HWNDPARENT, IntPtr.Zero);
    }
    long ex = GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
    long nextEx = (ex & ~WS_EX_TOOLWINDOW) | WS_EX_APPWINDOW;
    if (ex != nextEx) {
      SetWindowLongPtr(hwnd, GWL_EXSTYLE, new IntPtr(nextEx));
    }
    DisableNativeFrame(hwndVal);
    SetWindowPos(hwnd, new IntPtr(-2), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  }

  public static void PushBottom(long hwndVal) {
    EnforceBottom(new IntPtr(hwndVal));
  }

  public static void Raise(long hwndVal) {
    DetachDesktop(hwndVal);
    SetWindowPos(new IntPtr(hwndVal), IntPtr.Zero, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
  }
}
"@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $parts = $line.Split(' ')
  if ($parts.Length -eq 2) {
    $cmd = $parts[0]
    $h = [long]$parts[1]
    if ($cmd -eq 'ATTACH') { [DesktopEmbed]::AttachDesktop($h) }
    elseif ($cmd -eq 'DETACH') { [DesktopEmbed]::DetachDesktop($h) }
    elseif ($cmd -eq 'RAISE') { [DesktopEmbed]::Raise($h) }
    elseif ($cmd -eq 'BOTTOM') { [DesktopEmbed]::PushBottom($h) }
    elseif ($cmd -eq 'FRAME') { [DesktopEmbed]::DisableNativeFrame($h) }
  }
}
`;
  win32Helper = spawn(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', psInit],
    { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }
  );
  win32Helper.on('exit', () => {
    win32Helper = null;
  });
  return win32Helper;
}

function getMainHwndString() {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const buf = mainWindow.getNativeWindowHandle();
  return buf.length >= 8 ? buf.readBigUInt64LE(0).toString() : buf.readUInt32LE(0).toString();
}

function sendWin32Cmd(cmd) {
  const hwnd = getMainHwndString();
  if (!hwnd) return;
  try {
    const helper = ensureWin32Helper();
    helper.stdin.write(`${cmd} ${hwnd}\n`);
  } catch (e) {
    console.error('sendWin32Cmd failed:', e);
  }
}

function sendWindowToDesktopBottom() {
  if (!mainWindow || mainWindow.isDestroyed() || windowState.layerMode !== 'desktop' || temporarilyRaised) return;
  sendWin32Cmd('BOTTOM');
}

function scheduleBottomEnforce() {
  if (bottomTimer) clearTimeout(bottomTimer);
  sendWindowToDesktopBottom();
  bottomTimer = setTimeout(() => {
    sendWindowToDesktopBottom();
    setTimeout(() => sendWindowToDesktopBottom(), 140);
  }, 40);
}

function createTrayIcon() {
  const iconPath = path.join(__dirname, 'icon.png');
  if (fs.existsSync(iconPath)) {
    return nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32 });
  }
  return nativeImage.createEmpty();
}

function createWindow() {
  const loaded = loadWindowState();
  if (Object.hasOwn(WALLPAPER_PRESETS, loaded.wallpaperId)) {
    activeWallpaperId = loaded.wallpaperId;
  }
  const board = getBoardBounds();

  // Always start pinned on the desktop by default (never floating above other apps)
  windowState = {
    alwaysOnTop: false,
    layerMode: 'desktop',
    opacity: 1,
    widgetMode: Boolean(loaded.widgetMode),
    locked: Boolean(loaded.locked),
  };

  // Always compute bounds proportionally against the current screen workArea so switching to a 24"/27" monitor fits naturally
  savedNormalRatio = loaded.boundsRatio ? clampRatio(loaded.boundsRatio) : { ...BOARD_RATIO };
  const proportionalBounds = ratioToBounds(savedNormalRatio);
  savedNormalBounds = proportionalBounds;

  const initialBounds = windowState.widgetMode
    ? getWidgetBounds()
    : savedNormalBounds;

  mainWindow = new BrowserWindow({
    title: '',
    show: false,
    width: initialBounds.width,
    height: initialBounds.height,
    x: initialBounds.x,
    y: initialBounds.y,
    minWidth: windowState.widgetMode ? 320 : 620,
    minHeight: windowState.widgetMode ? 420 : 460,
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    maximizable: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: false,
    skipTaskbar: windowState.layerMode === 'desktop',
    hasShadow: false,
    resizable: true,
    movable: true,
    icon: createTrayIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Keep the web title for the renderer and let TitleBar render the only visible caption.
  mainWindow.on('page-title-updated', (event) => event.preventDefault());
  mainWindow.setTitle('');
  sendWin32Cmd('FRAME');

  // Keep OS window opacity at 1.0 so popups/modals remain 100% opaque while CSS controls independent UI & text opacity
  mainWindow.setOpacity(1);

  mainWindow.once('ready-to-show', () => {
    // Restore the saved outer bounds once Chromium has initialized the frameless window.
    mainWindow.setBounds(initialBounds);
    applyResponsiveZoom();
    if (temporarilyRaised) {
      showMainWindow();
    } else if (windowState.layerMode === 'desktop') {
      sendWin32Cmd('ATTACH');
      mainWindow.showInactive();
      scheduleBottomEnforce();
    } else {
      sendWin32Cmd('DETACH');
      mainWindow.show();
    }
  });

  // Native Win32 message hooks: intercept Z-order / activation instantaneously in desktop mode
  if (process.platform === 'win32' && typeof mainWindow.hookWindowMessage === 'function') {
    const enforceOnDesktop = () => {
      if (windowState.layerMode === 'desktop' && !temporarilyRaised) {
        sendWindowToDesktopBottom();
      }
    };
    // WM_ACTIVATE (0x0006), WM_SETFOCUS (0x0007), WM_WINDOWPOSCHANGED (0x0047)
    mainWindow.hookWindowMessage(0x0006, enforceOnDesktop);
    mainWindow.hookWindowMessage(0x0007, enforceOnDesktop);
    mainWindow.hookWindowMessage(0x0047, enforceOnDesktop);
  }

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(devUrl);
  } else if (fs.existsSync(distIndex)) {
    mainWindow.loadFile(distIndex);
  } else if (isDev) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(distIndex);
  }

  // Enforce lock without toggling OS WS_THICKFRAME (prevents classic white titlebar flash)
  mainWindow.on('will-resize', (event) => {
    if (windowState.locked) event.preventDefault();
  });
  mainWindow.on('will-move', (event) => {
    if (windowState.locked) event.preventDefault();
  });

  mainWindow.on('focus', () => {
    if (windowState.layerMode === 'desktop') {
      scheduleBottomEnforce();
    }
  });
  mainWindow.on('blur', returnToDesktop);
  mainWindow.on('hide', returnToDesktop);
  mainWindow.on('minimize', returnToDesktop);
  mainWindow.on('show', () => {
    if (windowState.layerMode === 'desktop' && !temporarilyRaised) {
      sendWin32Cmd('ATTACH');
      scheduleBottomEnforce();
    } else {
      sendWin32Cmd('FRAME');
    }
  });

  mainWindow.on('restore', () => sendWin32Cmd('FRAME'));

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // The native frame can emit resize/move during launch, even while locked.
  // Persist user gestures only, so repeated logins don't enlarge the calendar.
  mainWindow.on('resize', applyResponsiveZoom);
  const saveUserBounds = () => {
    if (!windowState.locked) persistCurrentState();
  };
  mainWindow.on('resized', saveUserBounds);
  mainWindow.on('moved', saveUserBounds);
}

function persistCurrentState() {
  if (!mainWindow || mainWindow.isDestroyed() || isAdaptingDisplay) return;
  const bounds = mainWindow.getBounds();
  if (!windowState.widgetMode) {
    savedNormalBounds = bounds;
    savedNormalRatio = boundsToRatio(bounds);
    applyResponsiveZoom();
  }
  saveWindowState({
    ...savedNormalBounds,
    boundsRatio: savedNormalRatio,
    ...windowState,
    wallpaperId: activeWallpaperId,
  });
}

function adaptWindowToDisplayChange() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  isAdaptingDisplay = true;
  try {
    const primary = screen.getPrimaryDisplay();
    if (windowState.widgetMode) {
      mainWindow.setBounds(getWidgetBounds(primary));
      mainWindow.webContents.setZoomFactor(1);
    } else {
      const nextBounds = ratioToBounds(savedNormalRatio, primary);
      savedNormalBounds = nextBounds;
      mainWindow.setBounds(nextBounds);
      applyResponsiveZoom();
    }
    if (windowState.layerMode === 'desktop') scheduleBottomEnforce();
  } finally {
    setTimeout(() => {
      isAdaptingDisplay = false;
    }, 120);
  }
}

const SHOW_SHORTCUT = 'Ctrl+Alt+J';
const LOGIN_NAME = '日记日';
let temporarilyRaised = false;

function launchTarget() {
  return {
    path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()],
  };
}

function loginOptions() {
  const target = launchTarget();
  return { path: target.path, args: [...target.args, '--autostart'] };
}

function getLaunchSettings() {
  if (process.platform !== 'win32') return null;
  // Electron can report openAtLogin=false for a custom Windows Run value name.
  const options = loginOptions();
  const login = app.getLoginItemSettings(options);
  return {
    openAtLogin: login.launchItems.some(item =>
      item.name === LOGIN_NAME && item.scope === 'user' && item.enabled &&
      item.path.toLowerCase() === options.path.toLowerCase()
    ),
    shortcut: globalShortcut.isRegistered(SHOW_SHORTCUT) ? SHOW_SHORTCUT : null,
  };
}

function setLaunchAtLogin(enabled) {
  if (process.platform !== 'win32' || typeof enabled !== 'boolean') return null;
  app.setLoginItemSettings({
    ...loginOptions(), name: LOGIN_NAME, openAtLogin: enabled, enabled,
  });
  return getLaunchSettings();
}

function createDesktopShortcut() {
  if (process.platform !== 'win32') return false;
  const target = launchTarget();
  const file = path.join(app.getPath('desktop'), '日记日.lnk');
  const exists = fs.existsSync(file);
  if (exists && shell.readShortcutLink(file).target.toLowerCase() !== target.path.toLowerCase()) {
    return false;
  }
  return shell.writeShortcutLink(file, exists ? 'update' : 'create', {
    target: target.path,
    cwd: path.dirname(target.path),
    args: [...target.args.map(arg => `"${arg}"`), '--show'].join(' '),
    description: '打开日记日',
  });
}

// Quick access temporarily releases the desktop guard without changing the saved layer.
function returnToDesktop() {
  if (isQuitting || windowState.layerMode !== 'desktop') return;
  if (temporarilyRaised) {
    temporarilyRaised = false;
    sendWin32Cmd('ATTACH');
  }
  scheduleBottomEnforce();
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  temporarilyRaised = windowState.layerMode === 'desktop';
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  if (temporarilyRaised) sendWin32Cmd('RAISE');
  mainWindow.moveTop();
  mainWindow.focus();
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip(globalShortcut.isRegistered(SHOW_SHORTCUT) ? `日记日 · ${SHOW_SHORTCUT}` : '日记日');

  const updateTrayMenu = () => {
    const contextMenu = Menu.buildFromTemplate([
      {
        label: '显示主窗口',
        click: showMainWindow,
      },
      {
        label: '对齐默认桌面区域',
        click: () => snapToBoard(),
      },
      { type: 'separator' },
      {
        label: windowState.layerMode === 'desktop' ? '✓ 贴合桌面' : '贴合桌面',
        click: () => {
          setLayerMode('desktop');
          updateTrayMenu();
        },
      },
      {
        label: windowState.layerMode === 'normal' ? '✓ 普通窗口' : '普通窗口',
        click: () => {
          setLayerMode('normal');
          updateTrayMenu();
        },
      },
      { type: 'separator' },
      {
        label: windowState.locked ? '✓ 锁定位置' : '锁定位置',
        click: () => {
          setLocked(!windowState.locked);
          updateTrayMenu();
        },
      },
      {
        label: '退出日记日',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(contextMenu);
  };

  updateTrayMenu();

  tray.on('click', () => {
    showMainWindow();
  });
}

function setLayerMode(mode) {
  temporarilyRaised = false;
  const valid = mode === 'normal' ? 'normal' : 'desktop';
  windowState.layerMode = valid;
  windowState.alwaysOnTop = false;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(false);
    if (valid === 'desktop') {
      mainWindow.setSkipTaskbar(true);
      sendWin32Cmd('ATTACH');
      scheduleBottomEnforce();
    } else {
      mainWindow.setSkipTaskbar(false);
      sendWin32Cmd('DETACH');
    }
    mainWindow.webContents.send('window-state-changed', windowState);
  }
  persistCurrentState();
}

function setAlwaysOnTop(_flag) {
  setLayerMode('normal');
}

function setWindowOpacity(_val) {
  // Opacity is now handled per-layer in CSS (UI background vs text content), keeping OS window crisp at 1.0
  windowState.opacity = 1;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setOpacity(1);
    mainWindow.webContents.send('window-state-changed', windowState);
  }
  persistCurrentState();
}

function setLocked(flag) {
  windowState.locked = Boolean(flag);
  if (mainWindow && !mainWindow.isDestroyed()) {
    // Never toggle setResizable/setMovable at runtime on frameless transparent Windows (causes native white caption bar)
    mainWindow.webContents.send('window-state-changed', windowState);
  }
  persistCurrentState();
}

function snapToBoard() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  windowState.widgetMode = false;
  savedNormalRatio = { ...BOARD_RATIO };
  const board = getBoardBounds();
  savedNormalBounds = board;
  mainWindow.setMinimumSize(620, 460);
  mainWindow.setBounds(board);
  applyResponsiveZoom();
  mainWindow.show();
  if (windowState.layerMode === 'desktop') scheduleBottomEnforce();
  mainWindow.webContents.send('window-state-changed', windowState);
  persistCurrentState();
}

function setWidgetMode(enabled) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const next = Boolean(enabled);
  if (next === windowState.widgetMode) return;

  if (next) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    savedNormalBounds = mainWindow.getBounds();
    savedNormalRatio = boundsToRatio(savedNormalBounds);
    windowState.widgetMode = true;
    mainWindow.setMinimumSize(320, 420);

    const display = screen.getDisplayMatching(savedNormalBounds);
    mainWindow.setBounds(getWidgetBounds(display));
    mainWindow.webContents.setZoomFactor(1);
  } else {
    windowState.widgetMode = false;
    mainWindow.setMinimumSize(620, 460);
    const display = screen.getDisplayMatching(mainWindow.getBounds());
    const target = ratioToBounds(savedNormalRatio, display);
    savedNormalBounds = target;
    mainWindow.setBounds(target);
    applyResponsiveZoom();
  }

  if (windowState.layerMode === 'desktop') scheduleBottomEnforce();
  mainWindow.webContents.send('window-state-changed', windowState);
  persistCurrentState();
}

function setWindowsWallpaper(imagePath, fit = 'fill') {
  return new Promise((resolve) => {
    if (!fs.existsSync(imagePath)) {
      resolve({ ok: false, error: '未找到配套壁纸文件：' + imagePath });
      return;
    }
    // Stretch keeps the matching board aligned on displays with different aspect ratios.
    const wallpaperStyle = fit === 'stretch' ? 2 : 10;
    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class Wallpaper {
  [DllImport("user32.dll", CharSet=CharSet.Auto)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name WallpaperStyle -Value ${wallpaperStyle}
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name TileWallpaper -Value 0
if ([Wallpaper]::SystemParametersInfo(20, 0, '${imagePath.replace(/'/g, "''")}', 3) -eq 0) {
  throw 'Windows could not apply the wallpaper.'
}
`;
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      (err) => {
        if (err) resolve({ ok: false, error: err.message });
        else resolve({ ok: true, path: imagePath });
      }
    );
  });
}

// IPC handlers
ipcMain.handle('launch:get', getLaunchSettings);
ipcMain.handle('launch:login', (_event, enabled) => setLaunchAtLogin(enabled));
ipcMain.handle('launch:shortcut', createDesktopShortcut);
ipcMain.handle('window:get-state', () => windowState);
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow || windowState.widgetMode) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  } else {
    mainWindow.maximize();
    return true;
  }
});
ipcMain.handle('window:close', () => mainWindow?.hide());
ipcMain.handle('window:quit', () => {
  isQuitting = true;
  app.quit();
});
ipcMain.handle('window:set-always-on-top', (_e, flag) => {
  setAlwaysOnTop(flag);
  return windowState;
});
ipcMain.handle('window:set-layer-mode', (_e, mode) => {
  setLayerMode(mode);
  return windowState;
});
ipcMain.handle('window:set-opacity', (_e, value) => {
  setWindowOpacity(value);
  return windowState;
});
ipcMain.handle('window:set-widget-mode', (_e, enabled) => {
  setWidgetMode(enabled);
  return windowState;
});
ipcMain.handle('window:set-locked', (_e, flag) => {
  setLocked(flag);
  return windowState;
});
ipcMain.handle('window:snap-to-board', () => {
  snapToBoard();
  return windowState;
});

ipcMain.handle('wallpaper:set', async (_e, wallpaperId) => {
  const id = wallpaperId ?? DEFAULT_WALLPAPER_ID;
  if (typeof id !== 'string' || !Object.hasOwn(WALLPAPER_PRESETS, id)) {
    return { ok: false, error: '未知的配套壁纸' };
  }
  const preset = WALLPAPER_PRESETS[id];
  const res = await setWindowsWallpaper(getWallpaperPath(id), preset.fit);
  if (res.ok) {
    activeWallpaperId = id;
    snapToBoard();
  }
  return res;
});

ipcMain.handle('wallpaper:pick-custom', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: '选择本地壁纸图片',
    properties: ['openFile'],
    filters: [{ name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'bmp', 'webp'] }],
  });
  if (canceled || !filePaths || !filePaths[0]) {
    return { ok: false, error: '已取消' };
  }
  return setWindowsWallpaper(filePaths[0]);
});

ipcMain.handle('wallpaper:open-folder', async () => {
  const wpPath = getWallpaperPath(activeWallpaperId);
  if (fs.existsSync(wpPath)) {
    shell.showItemInFolder(wpPath);
  } else {
    shell.openPath(path.dirname(wpPath));
  }
});

ipcMain.handle('data:load', loadStoredAppData);

ipcMain.handle('data:save', (_e, data) => {
  try {
    loadStoredAppData();
    const contents = JSON.stringify(validateAppData(data), null, 2);
    writeAppDataAtomically(getDataFilePath(), contents);
    writeAppDataAtomically(getDataBackupPath(), contents);
    return { ok: true };
  } catch (e) {
    console.error('Failed to save app data:', e);
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('llm:chat', async (_e, { baseUrl, apiKey, model, messages, timeoutMs }) => {
  try {
    const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
    const endpoint = cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : `${cleanBase}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: Number.isInteger(timeoutMs) && timeoutMs > 0
        ? AbortSignal.timeout(Math.min(timeoutMs, 60000))
        : undefined,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return { ok: false, error: `HTTP ${resp.status}: ${errText.slice(0, 200)}` };
    }

    const json = await resp.json();
    const content = json?.choices?.[0]?.message?.content;
    if (!content) {
      return { ok: false, error: '模型返回内容为空，请检查模型名称与接口格式。' };
    }
    return { ok: true, content: String(content).trim() };
  } catch (e) {
    return { ok: false, error: e?.message || String(e) };
  }
});

if (process.platform === 'win32' && !app.commandLine.hasSwitch('user-data-dir')) {
  const profile = path.join(app.getPath('appData'), 'papercal');
  if (app.getPath('userData') !== profile) {
    fs.mkdirSync(profile, { recursive: true });
    app.setPath('userData', profile);
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (!argv.includes('--autostart')) showMainWindow();
  });
  app.whenReady().then(() => {
    ensureWin32Helper();
    createWindow();
    if (process.platform === 'win32') globalShortcut.register(SHOW_SHORTCUT, showMainWindow);
    createTray();

    screen.on('display-metrics-changed', adaptWindowToDisplayChange);
    screen.on('display-added', adaptWindowToDisplayChange);
    screen.on('display-removed', adaptWindowToDisplayChange);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      } else {
        showMainWindow();
      }
    });
  });
}

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('before-quit', () => {
  isQuitting = true;
  if (win32Helper && !win32Helper.killed) {
    try {
      win32Helper.kill();
    } catch {}
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
