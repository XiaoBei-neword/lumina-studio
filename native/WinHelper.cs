using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace LuminaWinHelper
{
    internal static class Program
    {
        // --- DPI Awareness ---
        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        // --- Display Affinity ---
        [DllImport("user32.dll")]
        private static extern bool SetWindowDisplayAffinity(IntPtr hWnd, uint dwAffinity);
        private const uint WDA_EXCLUDEFROMCAPTURE = 0x00000011;

        // --- Monitors ---
        private delegate bool MonitorEnumDelegate(IntPtr hMonitor, IntPtr hdcMonitor, ref RECT lprcMonitor, IntPtr dwData);

        [DllImport("user32.dll")]
        private static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr lprcClip, MonitorEnumDelegate lpfnEnum, IntPtr dwData);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFOEX lpmi);

        [DllImport("shcore.dll")]
        private static extern int GetDpiForMonitor(IntPtr hmonitor, int dpiType, out uint dpiX, out uint dpiY);

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        private struct MONITORINFOEX
        {
            public int Size;
            public RECT Monitor;
            public RECT WorkArea;
            public uint Flags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
            public string DeviceName;
        }

        // --- Windows ---
        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

        private const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
        private const int DWMWA_CLOAKED = 14;

        // --- Mouse Hook & Cursor Info ---
        private delegate IntPtr LowLevelMouseProc(int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelMouseProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll")]
        private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("user32.dll")]
        private static extern bool GetCursorPos(out POINT lpPoint);

        [DllImport("user32.dll")]
        private static extern bool GetCursorInfo(ref CURSORINFO pci);

        [DllImport("user32.dll")]
        private static extern IntPtr LoadCursor(IntPtr hInstance, IntPtr lpCursorName);

        [DllImport("user32.dll")]
        private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

        [DllImport("user32.dll")]
        private static extern bool TranslateMessage(ref MSG lpMsg);

        [DllImport("user32.dll")]
        private static extern IntPtr DispatchMessage(ref MSG lpMsg);

        [DllImport("user32.dll")]
        private static extern bool PostThreadMessage(uint threadId, uint msg, UIntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT
        {
            public int X;
            public int Y;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MSLLHOOKSTRUCT
        {
            public POINT pt;
            public uint mouseData;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct CURSORINFO
        {
            public int cbSize;
            public int flags;
            public IntPtr hCursor;
            public POINT ptScreenPos;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MSG
        {
            public IntPtr hwnd;
            public uint message;
            public UIntPtr wParam;
            public IntPtr lParam;
            public uint time;
            public POINT pt;
        }

        private const int WH_MOUSE_LL = 14;
        private const uint WM_QUIT = 0x0012;
        private const int WM_MOUSEMOVE = 0x0200;
        private const int WM_LBUTTONDOWN = 0x0201;
        private const int WM_LBUTTONUP = 0x0202;
        private const int WM_RBUTTONDOWN = 0x0204;
        private const int WM_RBUTTONUP = 0x0205;
        private const int WM_MBUTTONDOWN = 0x0207;
        private const int WM_MBUTTONUP = 0x0208;
        private const int WM_MOUSEWHEEL = 0x020A;

        private struct QueuedMouseEvent
        {
            public double TimeMs;
            public int X;
            public int Y;
            public string EventName;
            public int Buttons;
            public int WheelDelta;
        }

        // Static fields so GC never collects the hook delegate
        private static LowLevelMouseProc _mouseProc;
        private static IntPtr _hookId = IntPtr.Zero;
        private static Stopwatch _sw;
        private static ConcurrentQueue<QueuedMouseEvent> _eventQueue;
        private static volatile int _buttonMask = 0;
        private static volatile bool _running = true;
        private static uint _mainThreadId = 0;
        private static Dictionary<IntPtr, string> _cursorMap;

        private static void EnableDpiAwareness()
        {
            try
            {
                // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
                SetProcessDpiAwarenessContext(new IntPtr(-4));
            }
            catch
            {
                try
                {
                    SetProcessDPIAware();
                }
                catch { }
            }
        }

        private static string EscapeJson(string s)
        {
            if (s == null) return "";
            StringBuilder sb = new StringBuilder(s.Length + 16);
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                switch (c)
                {
                    case '\\': sb.Append("\\\\"); break;
                    case '"': sb.Append("\\\""); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 32)
                        {
                            sb.AppendFormat("\\u{0:X4}", (int)c);
                        }
                        else
                        {
                            sb.Append(c);
                        }
                        break;
                }
            }
            return sb.ToString();
        }

        private static long GetUnixTimeMs()
        {
            DateTime epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            return (long)(DateTime.UtcNow - epoch).TotalMilliseconds;
        }

        public static int Main(string[] args)
        {
            Console.OutputEncoding = new UTF8Encoding(false);
            EnableDpiAwareness();

            if (args.Length == 0)
            {
                Console.Error.WriteLine("Usage: win-helper.exe <monitors|windows|exclude-window|track>");
                return 1;
            }

            string cmd = args[0].ToLowerInvariant();
            if (cmd == "monitors")
            {
                return RunMonitors();
            }
            if (cmd == "windows")
            {
                return RunWindows();
            }
            if (cmd == "exclude-window")
            {
                if (args.Length < 2)
                {
                    Console.Error.WriteLine("Missing hwnd argument");
                    return 1;
                }
                return RunExcludeWindow(args[1]);
            }
            if (cmd == "track")
            {
                int hz = 120;
                for (int i = 1; i < args.Length - 1; i++)
                {
                    if (args[i] == "--hz")
                    {
                        int parsed;
                        if (int.TryParse(args[i + 1], out parsed) && parsed >= 20 && parsed <= 240)
                        {
                            hz = parsed;
                        }
                    }
                }
                return RunTrack(hz);
            }

            Console.Error.WriteLine("Unknown command: " + cmd);
            return 1;
        }

        private class MonitorEntry
        {
            public int Index;
            public string DeviceName;
            public bool Primary;
            public int X;
            public int Y;
            public int Width;
            public int Height;
            public double ScaleFactor;
        }

        private static int RunMonitors()
        {
            List<MonitorEntry> list = new List<MonitorEntry>();
            int idx = 0;

            MonitorEnumDelegate callback = delegate(IntPtr hMonitor, IntPtr hdcMonitor, ref RECT lprcMonitor, IntPtr dwData)
            {
                MONITORINFOEX mi = new MONITORINFOEX();
                mi.Size = Marshal.SizeOf(typeof(MONITORINFOEX));
                if (GetMonitorInfo(hMonitor, ref mi))
                {
                    double scale = 1.0;
                    try
                    {
                        uint dpiX;
                        uint dpiY;
                        if (GetDpiForMonitor(hMonitor, 0, out dpiX, out dpiY) == 0 && dpiX > 0)
                        {
                            scale = Math.Round((double)dpiX / 96.0, 2);
                        }
                    }
                    catch { }

                    MonitorEntry entry = new MonitorEntry();
                    entry.Index = idx++;
                    entry.DeviceName = mi.DeviceName;
                    entry.Primary = (mi.Flags & 1) != 0;
                    entry.X = mi.Monitor.Left;
                    entry.Y = mi.Monitor.Top;
                    entry.Width = mi.Monitor.Right - mi.Monitor.Left;
                    entry.Height = mi.Monitor.Bottom - mi.Monitor.Top;
                    entry.ScaleFactor = scale;
                    list.Add(entry);
                }
                return true;
            };

            EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, callback, IntPtr.Zero);

            StringBuilder sb = new StringBuilder();
            sb.Append("[");
            for (int i = 0; i < list.Count; i++)
            {
                MonitorEntry m = list[i];
                if (i > 0) sb.Append(",");
                sb.AppendFormat(
                    CultureInfo.InvariantCulture,
                    "{{\"index\":{0},\"deviceName\":\"{1}\",\"primary\":{2},\"x\":{3},\"y\":{4},\"width\":{5},\"height\":{6},\"scaleFactor\":{7:0.##}}}",
                    m.Index,
                    EscapeJson(m.DeviceName),
                    m.Primary ? "true" : "false",
                    m.X,
                    m.Y,
                    m.Width,
                    m.Height,
                    m.ScaleFactor
                );
            }
            sb.Append("]");
            Console.WriteLine(sb.ToString());
            return 0;
        }

        private class WindowEntry
        {
            public long Hwnd;
            public string Title;
            public string ProcessName;
            public int X;
            public int Y;
            public int Width;
            public int Height;
        }

        private static int RunWindows()
        {
            List<WindowEntry> list = new List<WindowEntry>();

            EnumWindowsProc callback = delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (!IsWindowVisible(hWnd) || IsIconic(hWnd))
                {
                    return true;
                }

                int len = GetWindowTextLength(hWnd);
                if (len <= 0)
                {
                    return true;
                }

                int cloaked = 0;
                try
                {
                    if (DwmGetWindowAttribute(hWnd, DWMWA_CLOAKED, out cloaked, Marshal.SizeOf(typeof(int))) == 0 && cloaked != 0)
                    {
                        return true;
                    }
                }
                catch { }

                StringBuilder titleBuf = new StringBuilder(len + 1);
                GetWindowText(hWnd, titleBuf, titleBuf.Capacity);
                string title = titleBuf.ToString().Trim();
                if (title.Length == 0 || title == "Program Manager" || title == "Windows Input Experience")
                {
                    return true;
                }

                RECT rect;
                bool hasRect = false;
                try
                {
                    if (DwmGetWindowAttribute(hWnd, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, Marshal.SizeOf(typeof(RECT))) == 0)
                    {
                        hasRect = true;
                    }
                }
                catch
                {
                    rect = new RECT();
                }

                if (!hasRect)
                {
                    if (!GetWindowRect(hWnd, out rect))
                    {
                        return true;
                    }
                }

                int w = rect.Right - rect.Left;
                int h = rect.Bottom - rect.Top;
                if (w < 100 || h < 80)
                {
                    return true;
                }

                string procName = "";
                try
                {
                    uint pid;
                    GetWindowThreadProcessId(hWnd, out pid);
                    using (Process p = Process.GetProcessById((int)pid))
                    {
                        procName = p.ProcessName;
                    }
                }
                catch { }

                WindowEntry we = new WindowEntry();
                we.Hwnd = hWnd.ToInt64();
                we.Title = title;
                we.ProcessName = procName;
                we.X = rect.Left;
                we.Y = rect.Top;
                we.Width = w;
                we.Height = h;
                list.Add(we);
                return true;
            };

            EnumWindows(callback, IntPtr.Zero);

            StringBuilder sb = new StringBuilder();
            sb.Append("[");
            for (int i = 0; i < list.Count; i++)
            {
                WindowEntry w = list[i];
                if (i > 0) sb.Append(",");
                sb.AppendFormat(
                    CultureInfo.InvariantCulture,
                    "{{\"hwnd\":{0},\"title\":\"{1}\",\"processName\":\"{2}\",\"x\":{3},\"y\":{4},\"width\":{5},\"height\":{6}}}",
                    w.Hwnd,
                    EscapeJson(w.Title),
                    EscapeJson(w.ProcessName),
                    w.X,
                    w.Y,
                    w.Width,
                    w.Height
                );
            }
            sb.Append("]");
            Console.WriteLine(sb.ToString());
            return 0;
        }

        private static int RunExcludeWindow(string hwndArg)
        {
            long hwndVal;
            if (!long.TryParse(hwndArg, NumberStyles.Integer, CultureInfo.InvariantCulture, out hwndVal))
            {
                Console.Error.WriteLine("Invalid hwnd");
                return 1;
            }
            bool ok = SetWindowDisplayAffinity(new IntPtr(hwndVal), WDA_EXCLUDEFROMCAPTURE);
            Console.WriteLine(ok ? "OK" : "ERR");
            return ok ? 0 : 1;
        }

        private static void InitCursorMap()
        {
            _cursorMap = new Dictionary<IntPtr, string>();
            RegisterCursor(32512, "arrow");
            RegisterCursor(32513, "ibeam");
            RegisterCursor(32649, "pointer");
            RegisterCursor(32515, "crosshair");
            RegisterCursor(32514, "wait");
            RegisterCursor(32650, "wait");
            RegisterCursor(32644, "ew-resize");
            RegisterCursor(32645, "ns-resize");
            RegisterCursor(32642, "nwse-resize");
            RegisterCursor(32643, "nesw-resize");
            RegisterCursor(32646, "move");
            RegisterCursor(32648, "not-allowed");
        }

        private static void RegisterCursor(int id, string name)
        {
            IntPtr h = LoadCursor(IntPtr.Zero, new IntPtr(id));
            if (h != IntPtr.Zero && !_cursorMap.ContainsKey(h))
            {
                _cursorMap[h] = name;
            }
        }

        private static string GetCurrentCursorType(out bool visible)
        {
            CURSORINFO ci = new CURSORINFO();
            ci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
            if (GetCursorInfo(ref ci))
            {
                visible = (ci.flags & 1) != 0;
                string mapped;
                if (ci.hCursor != IntPtr.Zero && _cursorMap.TryGetValue(ci.hCursor, out mapped))
                {
                    return mapped;
                }
                return "arrow";
            }
            visible = true;
            return "arrow";
        }

        private static IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0 && _running)
            {
                int msg = wParam.ToInt32();
                MSLLHOOKSTRUCT data = (MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));
                string evName = null;
                int wheelDelta = 0;

                switch (msg)
                {
                    case WM_MOUSEMOVE:
                        evName = "move";
                        break;
                    case WM_LBUTTONDOWN:
                        _buttonMask |= 1;
                        evName = "ldown";
                        break;
                    case WM_LBUTTONUP:
                        _buttonMask &= ~1;
                        evName = "lup";
                        break;
                    case WM_RBUTTONDOWN:
                        _buttonMask |= 2;
                        evName = "rdown";
                        break;
                    case WM_RBUTTONUP:
                        _buttonMask &= ~2;
                        evName = "rup";
                        break;
                    case WM_MBUTTONDOWN:
                        _buttonMask |= 4;
                        evName = "mdown";
                        break;
                    case WM_MBUTTONUP:
                        _buttonMask &= ~4;
                        evName = "mup";
                        break;
                    case WM_MOUSEWHEEL:
                        wheelDelta = (short)((data.mouseData >> 16) & 0xFFFF);
                        evName = "wheel";
                        break;
                }

                if (evName != null)
                {
                    QueuedMouseEvent qe = new QueuedMouseEvent();
                    qe.TimeMs = _sw.Elapsed.TotalMilliseconds;
                    qe.X = data.pt.X;
                    qe.Y = data.pt.Y;
                    qe.EventName = evName;
                    qe.Buttons = _buttonMask;
                    qe.WheelDelta = wheelDelta;
                    _eventQueue.Enqueue(qe);
                }
            }
            return CallNextHookEx(_hookId, nCode, wParam, lParam);
        }

        private static int RunTrack(int hz)
        {
            InitCursorMap();
            _eventQueue = new ConcurrentQueue<QueuedMouseEvent>();
            _sw = Stopwatch.StartNew();
            _mainThreadId = GetCurrentThreadId();
            _running = true;

            _mouseProc = new LowLevelMouseProc(MouseHookCallback);
            using (Process curProcess = Process.GetCurrentProcess())
            using (ProcessModule curModule = curProcess.MainModule)
            {
                _hookId = SetWindowsHookEx(WH_MOUSE_LL, _mouseProc, GetModuleHandle(curModule.ModuleName), 0);
            }

            long startEpochMs = GetUnixTimeMs();
            Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "{{\"type\":\"ready\",\"epochMs\":{0}}}", startEpochMs));
            Console.Out.Flush();

            int sleepMs = Math.Max(4, (int)Math.Round(1000.0 / (double)hz));

            Thread worker = new Thread(delegate()
            {
                int lastX = int.MinValue;
                int lastY = int.MinValue;
                string lastCursor = "";
                bool lastVisible = true;
                double lastEmitMs = -1000.0;
                StringBuilder lineBuf = new StringBuilder(128);

                while (_running)
                {
                    bool emitted = false;
                    QueuedMouseEvent qe;
                    while (_eventQueue.TryDequeue(out qe))
                    {
                        bool vis;
                        string ctype = GetCurrentCursorType(out vis);
                        if (qe.EventName == "move" && (qe.TimeMs - lastEmitMs) < (sleepMs * 0.75) && ctype == lastCursor && vis == lastVisible)
                        {
                            // Coalesce ultra-dense move packets to target Hz
                            continue;
                        }
                        lineBuf.Length = 0;
                        lineBuf.AppendFormat(
                            CultureInfo.InvariantCulture,
                            "{{\"t\":{0:0.##},\"x\":{1},\"y\":{2},\"c\":\"{3}\",\"v\":{4},\"e\":\"{5}\",\"b\":{6},\"d\":{7}}}",
                            qe.TimeMs, qe.X, qe.Y, ctype, vis ? 1 : 0, qe.EventName, qe.Buttons, qe.WheelDelta
                        );
                        Console.WriteLine(lineBuf.ToString());
                        lastX = qe.X;
                        lastY = qe.Y;
                        lastCursor = ctype;
                        lastVisible = vis;
                        lastEmitMs = qe.TimeMs;
                        emitted = true;
                    }

                    // Periodic cursor shape/position poll so hover shape changes without movement are captured
                    POINT pt;
                    if (GetCursorPos(out pt))
                    {
                        double nowMs = _sw.Elapsed.TotalMilliseconds;
                        bool vis;
                        string ctype = GetCurrentCursorType(out vis);
                        bool changed = (pt.X != lastX || pt.Y != lastY || ctype != lastCursor || vis != lastVisible);
                        if (changed || (nowMs - lastEmitMs) >= 50.0)
                        {
                            lineBuf.Length = 0;
                            lineBuf.AppendFormat(
                                CultureInfo.InvariantCulture,
                                "{{\"t\":{0:0.##},\"x\":{1},\"y\":{2},\"c\":\"{3}\",\"v\":{4},\"e\":\"poll\",\"b\":{5},\"d\":0}}",
                                nowMs, pt.X, pt.Y, ctype, vis ? 1 : 0, _buttonMask
                            );
                            Console.WriteLine(lineBuf.ToString());
                            lastX = pt.X;
                            lastY = pt.Y;
                            lastCursor = ctype;
                            lastVisible = vis;
                            lastEmitMs = nowMs;
                            emitted = true;
                        }
                    }

                    if (emitted)
                    {
                        Console.Out.Flush();
                    }
                    Thread.Sleep(sleepMs);
                }
            });
            worker.IsBackground = true;
            worker.Start();

            Thread stdinThread = new Thread(delegate()
            {
                try
                {
                    string line;
                    while ((line = Console.In.ReadLine()) != null)
                    {
                        if (line.Trim().Equals("STOP", StringComparison.OrdinalIgnoreCase))
                        {
                            break;
                        }
                    }
                }
                catch { }
                _running = false;
                PostThreadMessage(_mainThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
            });
            stdinThread.IsBackground = true;
            stdinThread.Start();

            MSG msg;
            while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0)
            {
                TranslateMessage(ref msg);
                DispatchMessage(ref msg);
            }

            _running = false;
            if (_hookId != IntPtr.Zero)
            {
                UnhookWindowsHookEx(_hookId);
                _hookId = IntPtr.Zero;
            }
            return 0;
        }
    }
}
