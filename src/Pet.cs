using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.Collections.Generic;
using System.Web.Script.Serialization;

internal static class Pet
{
    internal static readonly string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AxolotlSkin","Pet");
    static readonly string[] Names={"pet.json","pet.gif","pet.png","idle.gif","idle.png","click.gif","click.png"};
    internal static void Create(string root)
    {
        Directory.CreateDirectory(root);
        if ((File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0) return;
        foreach(string name in new[]{"pet.json","PET.md"}) {
            string path=Path.Combine(root,name);
            if(File.Exists(path)) continue;
            using(var src=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            using(var dst=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                src.CopyTo(dst);
        }
    }

    internal static string Stamp(string root)
    {
        var stamp=new StringBuilder();
        try {
            foreach(string name in Names) {
                var info=new FileInfo(Path.Combine(root,name));
                if(info.Exists) stamp.Append(name).Append(info.Length).Append('/').Append(info.LastWriteTimeUtc.Ticks);
            }
        } catch(IOException) { return ""; } catch(UnauthorizedAccessException) { return ""; }
        return stamp.ToString();
    }

    internal static string Read(string root)
    {
        var files=new Dictionary<string,string>();
        try {
            if ((File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0) return "{}";
            foreach(string name in Names) {
                var info=new FileInfo(Path.Combine(root,name));
                if(!info.Exists || (info.Attributes&FileAttributes.ReparsePoint)!=0) continue;
                bool json=name=="pet.json";
                string key=json?"source":Path.GetFileNameWithoutExtension(name);
                if(files.ContainsKey(key)||info.Length>(json?131072:2097152))continue;
                using(var stream=new FileStream(info.FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)) {
                    byte[] data=new byte[(int)info.Length];
                    int n=0;
                    while(n<data.Length) {
                        int count=stream.Read(data,n,data.Length-n);
                        if(count==0)break;
                        n+=count;
                    }
                    if(n!=data.Length) continue;
                    if(json) { files[key]=Encoding.UTF8.GetString(data).TrimStart('\uFEFF');continue; }
                    bool gif=name.EndsWith(".gif");
                    if(n<10 || (gif ? Encoding.ASCII.GetString(data,0,3)!="GIF" :
                        BitConverter.ToString(data,0,8)!="89-50-4E-47-0D-0A-1A-0A")) continue;
                    files[key]="data:image/"+(gif?"gif":"png")+";base64,"+Convert.ToBase64String(data);
                }
            }
        } catch(IOException) { } catch(UnauthorizedAccessException) { }
        return new JavaScriptSerializer {MaxJsonLength=16777216}.Serialize(files);
    }
}
