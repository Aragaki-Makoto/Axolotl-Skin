using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("Axolotl Skin")]
[assembly: AssemblyDescription("Independent neural background and pixel pet for ChatGPT Desktop")]
[assembly: AssemblyVersion("1.0.1.0")]

internal sealed class Setup
{
    internal const string Name = "Axolotl Skin";
    readonly string folder;
    readonly string launcher;
    readonly string source;
    readonly Dictionary<string,string> links = new Dictionary<string,string>();
    readonly dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));

    internal Setup(string local, string desktop, string programs, string executable)
    {
        folder = Path.Combine(local, "AxolotlSkin");
        launcher = Path.Combine(folder, "AxolotlSkin.exe");
        source = executable;
        links[Path.Combine(desktop, Name + ".lnk")] = "/launch";
        links[Path.Combine(programs, Name + ".lnk")] = "/launch";
        links[Path.Combine(programs, Name + " - Restore.lnk")] = "/restore";
    }

    internal bool Installed { get { return File.Exists(launcher); } }

    bool OwnedLink(string path)
    {
        dynamic shortcut = shell.CreateShortcut(path);
        return String.Equals((string)shortcut.TargetPath, launcher, StringComparison.OrdinalIgnoreCase);
    }

    void Validate()
    {
        if (Directory.Exists(folder) && (File.GetAttributes(folder) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("安装目录是重定向链接，请检查 " + folder);
        if (Installed && AssemblyName.GetAssemblyName(launcher).Name != AssemblyName.GetAssemblyName(source).Name)
            throw new IOException("目标文件属于其他程序，请先检查 " + launcher);
    }

    internal void Install()
    {
        Validate();
        if (String.Equals(launcher, source, StringComparison.OrdinalIgnoreCase))
            throw new Exception("请从下载的安装包运行安装程序。");
        foreach (var link in links.Keys)
            if (File.Exists(link) && !OwnedLink(link))
                throw new IOException("存在其他同名快捷方式，请先重命名 " + link);

        Directory.CreateDirectory(folder);
        string staged = Path.Combine(folder, Guid.NewGuid().ToString("N") + ".tmp");
        string backup = staged + ".bak";
        var snapshots = new Dictionary<string,byte[]>();
        bool swapped = false;
        try
        {
            File.Copy(source, staged);
            if (Installed) File.Replace(staged, launcher, backup);
            else File.Move(staged, launcher);
            swapped = true;
            Pet.Create(Path.Combine(folder,"Pet"));
            foreach (var entry in links)
            {
                snapshots[entry.Key] = File.Exists(entry.Key) ? File.ReadAllBytes(entry.Key) : null;
                dynamic shortcut = shell.CreateShortcut(entry.Key);
                shortcut.TargetPath = launcher;
                shortcut.WorkingDirectory = folder;
                shortcut.Arguments = entry.Value;
                shortcut.Description = entry.Value == "/restore" ? "移除当前窗口的动效" : "启动 ChatGPT 并加载像素蝾螈和神经网";
                shortcut.IconLocation = launcher + ",0";
                shortcut.Save();
                if (!OwnedLink(entry.Key)) throw new IOException("无法验证快捷方式。");
            }
            File.Delete(backup);
        }
        catch
        {
            if (swapped)
            {
                if (File.Exists(backup)) File.Replace(backup, launcher, null);
                else File.Delete(launcher);
            }
            foreach (var item in snapshots)
                if (item.Value == null) File.Delete(item.Key);
                else File.WriteAllBytes(item.Key, item.Value);
            throw;
        }
        finally { File.Delete(staged); }
    }

    internal void Remove()
    {
        Validate();
        if (String.Equals(launcher, source, StringComparison.OrdinalIgnoreCase))
            throw new Exception("请从下载的安装包运行卸载。");
        File.Delete(launcher);
        foreach (var link in links.Keys)
            if (File.Exists(link) && OwnedLink(link)) File.Delete(link);
        if (Directory.Exists(folder) && Directory.GetFileSystemEntries(folder).Length == 0)
            Directory.Delete(folder);
    }

    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        try
        {
            if (args.Length == 1 && (args[0] == "/notices" || args[0] == "/license"))
            {
                using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(args[0] == "/license" ? "license.txt" : "notices.txt"))
                using (var reader = new StreamReader(stream))
                    MessageBox.Show(reader.ReadToEnd(), Name + (args[0] == "/license" ? " · MIT License" : " · Third-party notices"));
                return 0;
            }
            using (var mutex = new Mutex(false, @"Local\AxolotlSkin.Setup"))
            {
                try { if (!mutex.WaitOne(0)) throw new Exception("另一个 Axolotl Skin 操作正在进行，请稍后再试。"); }
                catch (AbandonedMutexException) { }
                try { Run(args); }
                finally { mutex.ReleaseMutex(); }
            }
            Desktop.WaitForWindows();
            return 0;
        }
        catch (Exception e)
        {
            MessageBox.Show(e.Message, Name, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }

    static void Run(string[] args)
    {
        var setup = new Setup(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            Environment.GetFolderPath(Environment.SpecialFolder.Programs), Application.ExecutablePath);
        string action = args.Length > 0 ? args[0] : "";
        if (action == "/launch" || action == "/restore")
        {
            Desktop.StopListener();
            Task.Run(() => Desktop.Start(action == "/restore",action == "/launch")).GetAwaiter().GetResult();
            return;
        }
        if (setup.Installed)
        {
            var choice = MessageBox.Show("已安装 Axolotl Skin。\n\n是  ·  更新或修复\n否  ·  卸载（下一步确认）\n取消  ·  退出",
                Name, MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
            if (choice == DialogResult.Cancel) return;
            if (choice == DialogResult.No)
            {
                if (MessageBox.Show("移除本工具和它创建的快捷方式？", Name, MessageBoxButtons.OKCancel) != DialogResult.OK) return;
                Desktop.StopListener();
                string message = "已卸载。";
                try { Task.Run(() => Desktop.Apply(true)).GetAwaiter().GetResult(); }
                catch (Exception) { message += " 当前窗口的动效可能持续到客户端退出。"; }
                setup.Remove();
                MessageBox.Show(message + "\n完全退出 ChatGPT 可关闭本次调试端口。", Name);
                return;
            }
        }
        Desktop.Check("check");
        Desktop.StopListener();
        setup.Install();
        MessageBox.Show("安装完成。请先保存 ChatGPT 中未保存的工作，再双击桌面的 Axolotl Skin。若客户端已打开但未启用调试端口，启动器会自动重启它。\n\n启动时会开启本机调试端口 9222，供主题连接。再次运行安装包可更新或卸载。", Name);
    }
}
