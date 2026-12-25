using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.WebSockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

internal static class Desktop
{
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);

    static void FocusChatGptWindow()
    {
        try
        {
            foreach (var proc in Process.GetProcessesByName("ChatGPT"))
            {
                using (proc)
                {
                    var handle = proc.MainWindowHandle;
                    if (handle == IntPtr.Zero) continue;
                    if (IsIconic(handle)) ShowWindowAsync(handle, 9);
                    SetForegroundWindow(handle);
                    return;
                }
            }
        }
        catch (Exception) { }
    }

    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 33554432 };
    const string Restore = "(() => { window[Symbol.for('local.codex-neural-background')]?.dispose(); return 'removed'; })()";
    const string Ready = "document.body && document.readyState !== 'loading' ? 'ready' : 'waiting'";

    static string Resource(string name)
    {
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var reader = new StreamReader(stream, Encoding.UTF8))
            return reader.ReadToEnd();
    }

    internal static string Check(string action)
    {
        // Only internal action names and the build-time package check are passed to PowerShell.
        if (action != "check" && action != "launch" && action != "restore")
            throw new ArgumentException("Unknown action");
        var info = new ProcessStartInfo
        {
            FileName = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
            Arguments = "-NoLogo -NoProfile -NonInteractive -Command \"& { " +
                Resource("desktop.ps1").Replace("\"", "\\\"") + "\n} " + action + "\"",
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        using (var process = Process.Start(info))
        {
            var output = process.StandardOutput.ReadToEndAsync();
            var errors = process.StandardError.ReadToEndAsync();
            if (!process.WaitForExit(45000))
                throw new TimeoutException("检测超时，请检查 Windows PowerShell 和客户端状态。");
            Task.WaitAll(output, errors);
            if (process.ExitCode != 0) throw new InvalidOperationException("Windows 无法检查客户端。请检查 PowerShell 及系统策略。");
            switch (output.Result.Trim())
            {
                case "missing": throw new Exception("请先为当前用户安装 Microsoft Store 版 ChatGPT（OpenAI.Codex）。");
                case "unsupported": throw new Exception("找不到受支持的 ChatGPT.exe，请检查桌面客户端版本。");
                case "occupied": throw new Exception("9222 端口归其他程序使用或未限制在本机，请关闭冲突程序再试。");
                case "running": throw new Exception("ChatGPT 已打开且未启用主题端口。请保存工作，从托盘完全退出 ChatGPT，再打开 Axolotl Skin。");
                case "alias": throw new Exception("找不到 chatgpt-desktop.exe。请检查 Windows 的应用执行别名。");
                case "ready": return "ready";
                case "online": return "online";
                case "offline":
                    if (action == "restore") return "offline";
                    throw new Exception("客户端未开启本地主题端口，可能与当前版本不兼容。");
                default: throw new Exception("无法确认客户端状态。");
            }
        }
    }

    internal sealed class Target
    {
        public string type { get; set; }
        public string url { get; set; }
        public string webSocketDebuggerUrl { get; set; }
    }

    static List<Uri> Windows()
    {
        var request = WebRequest.CreateHttp("http://127.0.0.1:9222/json/list");
        request.Proxy = null;
        request.AllowAutoRedirect = false;
        request.Timeout = request.ReadWriteTimeout = 3000;
        var windows = new List<Uri>();
        using (var response = request.GetResponse())
        using (var reader = new StreamReader(response.GetResponseStream()))
        {
            foreach (var target in Json.Deserialize<Target[]>(reader.ReadToEnd()))
            {
                if (target.type != "page" || target.url != "app://-/index.html") continue;
                Uri endpoint;
                if (!Uri.TryCreate(target.webSocketDebuggerUrl, UriKind.Absolute, out endpoint) ||
                    endpoint.Scheme != "ws" || endpoint.Host != "127.0.0.1" || endpoint.Port != 9222 ||
                    endpoint.UserInfo != "" || !endpoint.AbsolutePath.StartsWith("/devtools/page/", StringComparison.Ordinal))
                    throw new Exception("拒绝连接异常的窗口地址。");
                windows.Add(endpoint);
            }
        }
        return windows;
    }

    static async Task<string> Evaluate(ClientWebSocket socket, int id, string expression, CancellationToken token)
    {
        var message = Json.Serialize(new {
            id, method = "Runtime.evaluate", @params = new { expression, returnByValue = true }
        });
        await socket.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(message)), WebSocketMessageType.Text, true, token);
        var buffer = new ArraySegment<byte>(new byte[8192]);
        while (true)
        {
            using (var data = new MemoryStream())
            {
                WebSocketReceiveResult part;
                do
                {
                    part = await socket.ReceiveAsync(buffer, token);
                    if (part.MessageType != WebSocketMessageType.Text || data.Length + part.Count > 1048576)
                        throw new IOException("窗口连接已关闭或返回异常数据。");
                    data.Write(buffer.Array, 0, part.Count);
                } while (!part.EndOfMessage);
                dynamic reply = Json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(data.ToArray()));
                if (!reply.ContainsKey("id") || reply["id"] != id) continue;
                if (reply.ContainsKey("error") || reply["result"].ContainsKey("exceptionDetails"))
                    throw new Exception("窗口无法运行主题，请检查客户端版本。");
                return (string)reply["result"]["result"]["value"];
            }
        }
    }

    static readonly List<Task> listeners = new List<Task>();
    const string StopName = @"Local\AxolotlSkin.Usage.Stop";
    static EventWaitHandle stop;
    internal static void StopListener()
    {
        EventWaitHandle signal;
        if (!EventWaitHandle.TryOpenExisting(StopName, out signal)) return;
        using (signal) signal.Set();
        for(int i=0;i<100;i++) {
            Thread.Sleep(40);
            if(!EventWaitHandle.TryOpenExisting(StopName,out signal)) return;
            signal.Dispose();
        }
        throw new IOException("请稍后再试，旧版用量监听器仍在退出。");
    }

    internal static void WaitForWindows()
    {
        if (listeners.Count==0) return;
        using(stop) {
            var done=Task.WhenAll(listeners);
            WaitHandle.WaitAny(new WaitHandle[]{stop,((IAsyncResult)done).AsyncWaitHandle});
        }
    }

    static async Task Listen(ClientWebSocket socket,string petStamp)
    {
        const string api="window[Symbol.for('local.codex-neural-background')]";
        string previous="0";
        int id=10;
        using(socket) try {
            while(socket.State==WebSocketState.Open) {
                await Task.Delay(900);
                string entry;
                using(var timeout=new CancellationTokenSource(8000))
                    entry=await Evaluate(socket,id++,"String("+api+"?.homeEntry ?? 'closed')",timeout.Token);
                if(entry=="closed") return;
                string stamp=Pet.Stamp(Pet.Root);
                if(stamp!=petStamp) {
                    await Task.Delay(180);
                    if(stamp==Pet.Stamp(Pet.Root)) {
                        using(var timeout=new CancellationTokenSource(8000))
                            await Evaluate(socket,id++,"location.protocol==='app:' && "+api+"?.setPet("+Pet.Read(Pet.Root)+"); 'done'",timeout.Token);
                        petStamp=stamp;
                    }
                }
                if(entry==previous || entry=="0") continue;
                string rows;
                try { rows=Activity.Summary(); } catch { previous=entry; continue; }
                using(var timeout=new CancellationTokenSource(8000))
                    await Evaluate(socket,id++,"location.protocol==='app:' && "+api+"?.update("+rows+","+Activity.bytesRead+"); 'done'",timeout.Token);
                previous=entry;
            }
        } catch(WebSocketException) { }
          catch(OperationCanceledException) { }
          catch(IOException) { }
    }

    internal static Task<int> Apply(bool restore) { return Start(restore,false); }
    internal static async Task<int> Start(bool restore, bool watch)
    {
        if (Check(restore ? "restore" : "launch") == "offline") return 0;
        if(watch) stop=new EventWaitHandle(false,EventResetMode.ManualReset,StopName);
        string rows = "[]";
        if (!restore) { try { rows = Activity.Summary(); } catch (Exception) { } }
        var deadline = DateTime.UtcNow.AddSeconds(22);
        var completed = new HashSet<Uri>();
        string stamp=restore?"":Pet.Stamp(Pet.Root);
        string script = restore ? Restore : "(() => {\nconst initialPet="+Pet.Read(Pet.Root)+";\nconst usageRows = " + rows + ";\n" + Resource("activity.js") + "\nreturn " + Resource("overlay.js") + "\n})()";
        do
        {
            List<Uri> windows;
            try { windows = Windows(); }
            catch (WebException)
            {
                if (restore) throw;
                windows = new List<Uri>();
            }
            if (restore && windows.Count == 0) return 0;
            foreach (var endpoint in windows)
            {
                if (completed.Contains(endpoint)) continue;
                using (var timeout = new CancellationTokenSource(5500))
                {
                    var socket = new ClientWebSocket();
                    bool owned=false;
                    try {
                    socket.Options.Proxy = null;
                    await socket.ConnectAsync(endpoint, timeout.Token);
                    if (await Evaluate(socket, 1, Ready, timeout.Token) != "ready") continue;
                    string result = await Evaluate(socket, 2, script, timeout.Token);
                    if (result != (restore ? "removed" : "installed")) throw new Exception("主题未成功加载。");
                    completed.Add(endpoint);
                    if (!restore) { await Evaluate(socket, 3, "window.focus(); 'focused'", timeout.Token); FocusChatGptWindow(); }
                    if(watch) {
                        listeners.Add(Listen(socket,stamp));
                        owned=true;
                    }
                    } finally { if(!owned) socket.Dispose(); }
                }
            }
            if (windows.Count > 0 && windows.TrueForAll(completed.Contains)) return completed.Count;
            await Task.Delay(500);
        } while (DateTime.UtcNow < deadline);
        throw new TimeoutException("未找到可用的聊天窗口。请先打开 ChatGPT 主窗口，再试一次。");
    }
}
