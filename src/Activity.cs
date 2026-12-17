using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Globalization;
using System.Web.Script.Serialization;

internal static class Activity
{
    // Only the first bytes of each JSONL record are needed. Skip large tool outputs and images.
    static IEnumerable<string> Records(string path, Cursor cursor)
    {
        byte[] buffer = new byte[131072], prefix = new byte[8192];
        int length = 0;
        using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read,
            FileShare.ReadWrite | FileShare.Delete, buffer.Length, FileOptions.SequentialScan))
        {
            stream.Position = cursor.offset;
            long remaining = stream.Length - cursor.offset;
            while (remaining > 0)
            {
                int read = stream.Read(buffer, 0, (int)Math.Min(buffer.Length, remaining));
                if (read == 0) break;
                remaining -= read;
                bytesRead += read;
                for (int start = 0; start < read;)
                {
                    int end = Array.IndexOf(buffer, (byte)10, start, read - start);
                    int count = Math.Min(prefix.Length - length, (end < 0 ? read : end) - start);
                    if (count > 0) Buffer.BlockCopy(buffer, start, prefix, length, count);
                    length += count;
                    if (end < 0) break;
                    cursor.offset = stream.Position - read + end + 1;
                    string header = Encoding.UTF8.GetString(prefix, 0, Math.Min(240, length));
                    if (header.Contains("\"token_usage_record\"") || header.Contains("\"turn_context\"") ||
                        header.Contains("\"role\":\"user\"") || header.Contains("\"token_count\""))
                        yield return Encoding.UTF8.GetString(prefix, 0, length);
                    length = 0;
                    start = end + 1;
                }
            }
        }
    }

    static readonly Regex Timestamp = new Regex("\"timestamp\":\"([^\"]+)\"", RegexOptions.Compiled);
    static readonly Regex Model = new Regex("\"model\":\"([a-zA-Z0-9._:/-]{1,90})\"", RegexOptions.Compiled);
    static readonly Regex Usage = new Regex("\"usage\":\\{[^}]*\"total_tokens\":(\\d+)", RegexOptions.Compiled);
    static readonly Regex Cumulative = new Regex("\"total_token_usage\":\\{[^}]*\"total_tokens\":(\\d+)", RegexOptions.Compiled);
    static readonly Regex Response = new Regex("\"response_id\":\"([^\"]+)\"", RegexOptions.Compiled);
    static readonly Regex User = new Regex("\"role\":\"user\",\"content\":\\[\\{\"type\":\"input_text\",\"text\":\"(?!<(environment_context|permissions instructions|collaboration_mode|turn_aborted|subagent_notification|user_instructions|system_reminder)|# AGENTS\\.md)", RegexOptions.Compiled);

    static readonly Regex Input = new Regex("\"input_tokens\":(\\d+)", RegexOptions.Compiled);
    static readonly Regex Output = new Regex("\"output_tokens\":(\\d+)", RegexOptions.Compiled);

    internal sealed class Row
    {
        public string day;
        public int hour;
        public int session;
        public string model;
        public long tokens, input, output;
        public int messages;
    }

    static IEnumerable<string> Logs(string root)
    {
        var pending = new Stack<string>();
        pending.Push(root);
        while (pending.Count > 0) {
            var dir = pending.Pop();
            string[] files;
            try {
                files = Directory.GetFiles(dir, "rollout-*.jsonl");
                foreach (string child in Directory.GetDirectories(dir))
                    if ((File.GetAttributes(child) & FileAttributes.ReparsePoint) == 0) pending.Push(child);
            }
            catch (IOException) { continue; }
            catch (UnauthorizedAccessException) { continue; }
            foreach (string file in files) yield return file;
        }
    }

    sealed class Cursor
    {
        public long offset, total, priorInput, priorOutput;
        public int session;
        public string model = "未知";
        public bool detailed;
        public DateTime created, written;
        public long size;
        public Dictionary<string,Row> rows = new Dictionary<string,Row>();
        public Dictionary<string,Row> legacy = new Dictionary<string,Row>();
        public Dictionary<string,Row> details = new Dictionary<string,Row>();
    }
    static readonly Dictionary<string,Cursor> files = new Dictionary<string,Cursor>(StringComparer.OrdinalIgnoreCase);
    static int sequence;
    public static long bytesRead;
    static void Add(Dictionary<string,Row> rows, string key, Row value)
    {
        Row row;
        if (!rows.TryGetValue(key, out row)) {
            row = new Row {day=value.day,hour=value.hour,session=value.session,model=value.model};
            rows.Add(key,row);
        }
        row.tokens += value.tokens;
        row.input += value.input;
        row.output += value.output;
        row.messages += value.messages;
    }
    static void ReadNew(string path, Cursor c)
    {
        foreach (string line in Records(path,c)) {
            if (line.Contains("\"type\":\"turn_context\""))
            {
                var match = Model.Match(line);
                if (match.Success) c.model = match.Groups[1].Value;
                continue;
            }
            string id = null;
            long tokens = 0, input = 0, output = 0;
            Match usage = Match.Empty;
            int messages = 0;
            if (line.Contains("\"type\":\"token_usage_record\""))
            {
                if (!Int64.TryParse((usage = Usage.Match(line)).Groups[1].Value, out tokens)) continue;
                c.detailed = true;
                id = Response.Match(line).Groups[1].Value;
            }
            else if (line.Contains("\"type\":\"token_count\""))
            {
                long next;
                if (c.detailed || !Int64.TryParse((usage = Cumulative.Match(line)).Groups[1].Value, out next)) continue;
                tokens = Math.Max(0, next - c.total);
                c.total = next;
            }
            else if (User.IsMatch(line)) messages = 1;
            else continue;
            if (messages == 0) {
                Int64.TryParse(Input.Match(usage.Value).Groups[1].Value, out input);
                Int64.TryParse(Output.Match(usage.Value).Groups[1].Value, out output);
                if (!c.detailed) {
                    long oldInput = c.priorInput, oldOutput = c.priorOutput;
                    c.priorInput = input;
                    c.priorOutput = output;
                    input = Math.Max(0, input - oldInput);
                    output = Math.Max(0, output - oldOutput);
                }
            }
            DateTimeOffset stamp;
            if (!DateTimeOffset.TryParse(Timestamp.Match(line).Groups[1].Value, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out stamp)) continue;
            var local = stamp.LocalDateTime;
            string day = local.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            string key = day + ":" + local.Hour + ":" + c.session + ":" + c.model;
            var value = new Row { day=day,hour=local.Hour,session=c.session,model=c.model,
                tokens=tokens,input=input,output=output,messages=messages };
            if (!String.IsNullOrEmpty(id)) c.details[id] = value;
            else Add(!c.detailed && messages==0 ? c.legacy : c.rows,key,value);
        }
    }

    public static string Summary()
    {
        lock(files) {
            bytesRead=0;
            string home = Environment.GetEnvironmentVariable("CODEX_HOME");
            if (String.IsNullOrEmpty(home)) home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".codex");
            var active = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string dir in new[] { "sessions", "archived_sessions" }) {
                string root=Path.Combine(home,dir);
                foreach(string path in Logs(root)) {
                    // Archiving moves the file without changing its rollout name.
                    string name=Path.Combine(home,Path.GetFileName(path));
                    if (!active.Add(name)) continue;
                    try {
                        var info=new FileInfo(path);
                        long size=info.Length;
                        Cursor c;
                        if (!files.TryGetValue(name,out c) || size<c.size || c.created!=info.CreationTimeUtc ||
                            (size==c.size && c.written!=info.LastWriteTimeUtc)) {
                            files[name]=c=new Cursor { session=++sequence,created=info.CreationTimeUtc };
                        }
                        if (size>c.offset) ReadNew(path,c);
                        c.size=size;
                        c.written=info.LastWriteTimeUtc;
                    } catch(IOException) { } catch(UnauthorizedAccessException) { }
                }
            }
            foreach(string name in new List<string>(files.Keys)) if(!active.Contains(name)) files.Remove(name);
            var rows=new Dictionary<string,Row>();
            var seen=new HashSet<string>();
            foreach(Cursor c in files.Values) {
                foreach(var pair in c.rows) Add(rows,pair.Key,pair.Value);
                if (!c.detailed) foreach(var pair in c.legacy) Add(rows,pair.Key,pair.Value);
                foreach(var pair in c.details) if(seen.Add(pair.Key)) {
                    Row r=pair.Value;
                    Add(rows,r.day+":"+r.hour+":"+r.session+":"+r.model,r);
                }
            }
            return new JavaScriptSerializer {MaxJsonLength=16777216}.Serialize(rows.Values);
        }
    }
}
