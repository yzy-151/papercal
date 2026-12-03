const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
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

function getBoardBounds() {
  const display = screen.getPrimaryDisplay();
  const { x, y, width, height } = display.bounds;
  const left = Math.round(x + width * BOARD_RATIO.left);
  const top = Math.round(y + height * BOARD_RATIO.top);
  const right = Math.round(x + width * (BOARD_RATIO.left + BOARD_RATIO.width));
  const bottom = Math.round(y + height * (BOARD_RATIO.top + BOARD_RATIO.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function getDataFilePath() {
  return path.join(app.getPath('userData'), 'papercal-data.json');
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
let windowState = {
  alwaysOnTop: false,
  layerMode: 'desktop',
  opacity: 0.94,
  widgetMode: false,
  locked: false,
};

/**
 * Persistent zero-latency Win32 helper process for true desktop embedding:
 * - Binds GWLP_HWNDPARENT to Progman so Win+D never minimizes the calendar
 * - Sets WS_EX_TOOLWINDOW so it behaves like a desktop widget (hidden from Alt+Tab)
 * - Instantly pushes Z-order to HWND_BOTTOM (<2ms) so it stays strictly below all apps
 */
function ensureWin32Helper() {
  if (win32Helper && !win32Helper.killed) return win32Helper;
  const psInit = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class DesktopEmbed {
  public const int GWL_EXSTYLE = -20;
  public const int GWLP_HWNDPARENT = -8;
  public const long WS_EX_TOOLWINDOW = 0x00000080L;
  public const uint SWP_NOSIZE = 0x0001;
  public const uint SWP_NOMOVE = 0x0002;
  public const uint SWP_NOACTIVATE = 0x0010;
  public const uint SWP_FRAMECHANGED = 0x0020;

  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")]
  public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);

  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")]
  public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

  public static void AttachDesktop(long hwndVal) {
    IntPtr hwnd = new IntPtr(hwndVal);
    IntPtr progman = FindWindow("Progman", null);
    if (progman != IntPtr.Zero) {
      SetWindowLongPtr(hwnd, GWLP_HWNDPARENT, progman);
    }
    long ex = GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
    SetWindowLongPtr(hwnd, GWL_EXSTYLE, new IntPtr(ex | WS_EX_TOOLWINDOW));
    SetWindowPos(hwnd, new IntPtr(1), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  }

  public static void DetachDesktop(long hwndVal) {
    IntPtr hwnd = new IntPtr(hwndVal);
    SetWindowLongPtr(hwnd, GWLP_HWNDPARENT, IntPtr.Zero);
    long ex = GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
    SetWindowLongPtr(hwnd, GWL_EXSTYLE, new IntPtr(ex & ~WS_EX_TOOLWINDOW));
    SetWindowPos(hwnd, new IntPtr(-2), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  }

  public static void PushBottom(long hwndVal) {
    IntPtr hwnd = new IntPtr(hwndVal);
    SetWindowPos(hwnd, new IntPtr(1), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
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
    elseif ($cmd -eq 'BOTTOM') { [DesktopEmbed]::PushBottom($h) }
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
  if (!mainWindow || mainWindow.isDestroyed() || windowState.layerMode !== 'desktop') return;
  sendWin32Cmd('BOTTOM');
}

function scheduleBottomEnforce() {
  if (bottomTimer) clearTimeout(bottomTimer);
  sendWindowToDesktopBottom();
  bottomTimer = setTimeout(() => {
    sendWindowToDesktopBottom();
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

  const initialLayerMode =
    loaded.layerMode === 'desktop' || loaded.layerMode === 'normal' || loaded.layerMode === 'top'
      ? loaded.layerMode
      : loaded.alwaysOnTop
      ? 'top'
      : 'desktop';

  windowState = {
    alwaysOnTop: initialLayerMode === 'top',
    layerMode: initialLayerMode,
    opacity: typeof loaded.opacity === 'number' ? Math.max(0.25, Math.min(1, loaded.opacity)) : 0.94,
    widgetMode: Boolean(loaded.widgetMode),
    locked: Boolean(loaded.locked),
  };

  savedNormalBounds = {
    x: typeof loaded.x === 'number' ? loaded.x : board.x,
    y: typeof loaded.y === 'number' ? loaded.y : board.y,
    width: typeof loaded.width === 'number' ? loaded.width : board.width,
    height: typeof loaded.height === 'number' ? loaded.height : board.height,
  };

  const width = windowState.widgetMode ? 370 : savedNormalBounds.width;
  const height = windowState.widgetMode ? 580 : savedNormalBounds.height;

  mainWindow = new BrowserWindow({
    width,
    height,
    x: savedNormalBounds.x,
    y: savedNormalBounds.y,
    minWidth: windowState.widgetMode ? 320 : 620,
    minHeight: windowState.widgetMode ? 420 : 460,
    frame: false,
    thickFrame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: windowState.layerMode === 'top',
    skipTaskbar: windowState.layerMode === 'desktop',
    hasShadow: false,
    resizable: !windowState.locked,
    movable: !windowState.locked,
    icon: createTrayIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setOpacity(windowState.opacity);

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

  mainWindow.once('ready-to-show', () => {
    if (windowState.layerMode === 'desktop') {
      sendWin32Cmd('ATTACH');
      scheduleBottomEnforce();
    }
  });

  // Intercept WM_WINDOWPOSCHANGED (0x0047) & focus/blur to keep window pinned strictly on desktop below all other apps
  if (typeof mainWindow.hookWindowMessage === 'function') {
    mainWindow.hookWindowMessage(0x0047, () => {
      if (windowState.layerMode === 'desktop') {
        sendWindowToDesktopBottom();
      }
    });
  }

  mainWindow.on('focus', () => {
    if (windowState.layerMode === 'desktop') {
      scheduleBottomEnforce();
    }
  });
  mainWindow.on('blur', () => {
    if (windowState.layerMode === 'desktop') {
      scheduleBottomEnforce();
    }
  });
  mainWindow.on('show', () => {
    if (windowState.layerMode === 'desktop') {
      sendWin32Cmd('ATTACH');
      scheduleBottomEnforce();
    }
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('resize', persistCurrentState);
  mainWindow.on('move', persistCurrentState);
}

function persistCurrentState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getBounds();
  if (!windowState.widgetMode) {
    savedNormalBounds = bounds;
  }
  saveWindowState({
    ...savedNormalBounds,
    ...windowState,
    wallpaperId: activeWallpaperId,
  });
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('日记日');

  const updateTrayMenu = () => {
    const contextMenu = Menu.buildFromTemplate([
      {
        label: '显示主窗口',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            if (windowState.layerMode !== 'desktop') mainWindow.focus();
          }
        },
      },
      {
        label: '对齐默认桌面区域',
        click: () => snapToBoard(),
      },
      { type: 'separator' },
      {
        label: windowState.layerMode === 'desktop' ? '✓ 嵌入桌面（壁纸之上）' : '嵌入桌面（壁纸之上）',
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
      {
        label: windowState.layerMode === 'top' ? '✓ 窗口置顶' : '窗口置顶',
        click: () => {
          setLayerMode('top');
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
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      if (windowState.layerMode !== 'desktop') mainWindow.focus();
    } else {
      mainWindow.show();
    }
  });
}

function setLayerMode(mode) {
  const valid = mode === 'desktop' || mode === 'normal' || mode === 'top' ? mode : 'desktop';
  windowState.layerMode = valid;
  windowState.alwaysOnTop = valid === 'top';
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (valid === 'desktop') {
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setSkipTaskbar(true);
      sendWin32Cmd('ATTACH');
      scheduleBottomEnforce();
    } else {
      sendWin32Cmd('DETACH');
      mainWindow.setSkipTaskbar(false);
      mainWindow.setAlwaysOnTop(valid === 'top', 'floating');
    }
    mainWindow.webContents.send('window-state-changed', windowState);
  }
  persistCurrentState();
}

function setAlwaysOnTop(flag) {
  setLayerMode(flag ? 'top' : 'desktop');
}

function setWindowOpacity(val) {
  const clamped = Math.max(0.25, Math.min(1, Number(val) || 1));
  windowState.opacity = clamped;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setOpacity(clamped);
    mainWindow.webContents.send('window-state-changed', windowState);
  }
  persistCurrentState();
}

function setLocked(flag) {
  windowState.locked = Boolean(flag);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setResizable(!windowState.locked);
    mainWindow.setMovable(!windowState.locked);
    mainWindow.webContents.send('window-state-changed', windowState);
  }
  persistCurrentState();
}

function snapToBoard() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  windowState.widgetMode = false;
  const board = getBoardBounds();
  savedNormalBounds = board;
  const wasResizable = mainWindow.isResizable();
  if (!wasResizable) mainWindow.setResizable(true);
  mainWindow.setMinimumSize(620, 460);
  mainWindow.setBounds(board);
  if (!wasResizable) mainWindow.setResizable(false);
  mainWindow.show();
  if (windowState.layerMode === 'desktop') scheduleBottomEnforce();
  mainWindow.webContents.send('window-state-changed', windowState);
  persistCurrentState();
}

function setWidgetMode(enabled) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const next = Boolean(enabled);
  if (next === windowState.widgetMode) return;

  const wasResizable = mainWindow.isResizable();
  if (!wasResizable) mainWindow.setResizable(true);

  if (next) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    savedNormalBounds = mainWindow.getBounds();
    windowState.widgetMode = true;
    mainWindow.setMinimumSize(320, 420);

    const display = screen.getDisplayMatching(savedNormalBounds);
    const { width: workW, x: workX, y: workY } = display.workArea;
    const widgetW = 356;
    const widgetH = 540;
    mainWindow.setBounds({
      x: workX + workW - widgetW - 24,
      y: workY + 28,
      width: widgetW,
      height: widgetH,
    });
  } else {
    windowState.widgetMode = false;
    mainWindow.setMinimumSize(620, 460);
    const board = getBoardBounds();
    mainWindow.setBounds({
      x: savedNormalBounds?.x ?? board.x,
      y: savedNormalBounds?.y ?? board.y,
      width: Math.max(620, savedNormalBounds?.width ?? board.width),
      height: Math.max(460, savedNormalBounds?.height ?? board.height),
    });
  }

  if (!wasResizable) mainWindow.setResizable(false);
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

ipcMain.handle('data:load', () => {
  try {
    const filePath = getDataFilePath();
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (e) {
    console.error('Failed to load app data:', e);
  }
  return null;
});

ipcMain.handle('data:save', (_e, data) => {
  try {
    const filePath = getDataFilePath();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return { ok: true };
  } catch (e) {
    console.error('Failed to save app data:', e);
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('llm:chat', async (_e, { baseUrl, apiKey, model, messages }) => {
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

app.whenReady().then(() => {
  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
});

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
