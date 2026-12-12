using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;

namespace DreamSkin.ThemeManager;

internal static class OpenCodeGo
{
    private static readonly string FileName = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CodexDreamSkin", "opencode-go.dat");
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = TimeSpan.FromSeconds(10), MaxResponseContentBufferSize = 65536
    };
    private static bool Valid(string key) => key is { Length: >= 12 and <= 512 } && key.All(c => c is >= '!' and <= '~');
    internal static string[] Load()
    {
        SafeFiles.CheckPath(FileName);
        if (!File.Exists(FileName)) return [];
        using var stream = new FileStream(FileName, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        if (stream.Length is < 1 or > 16384) throw new StoreException("invalidData");
        var bytes = new byte[stream.Length];
        stream.ReadExactly(bytes);
        var data = ProtectedData.Unprotect(bytes, null, DataProtectionScope.CurrentUser);
        try
        {
            var keys = JsonSerializer.Deserialize<string[]>(data);
            if (keys == null || keys.Length > 8 || !keys.All(Valid)) throw new StoreException("invalidData");
            return keys;
        }
        finally { CryptographicOperations.ZeroMemory(data); }
    }

    private static void Save(List<string> keys)
    {
        var data = JsonSerializer.SerializeToUtf8Bytes(keys);
        try { ThemeSafeCSSStore.AtomicWrite(FileName, ProtectedData.Protect(data, null, DataProtectionScope.CurrentUser)); }
        finally { CryptographicOperations.ZeroMemory(data); }
    }

    internal static async Task SaveVerifiedAsync(int index, string key, CancellationToken token)
    {
        var keys = Load().ToList();
        if (!Valid(key) || keys.Contains(key) || (index < 0 && keys.Count >= 8)) throw new StoreException("invalidData");
        await QueryAsync(key, token);
        if (index < 0) keys.Add(key);
        else keys[index] = key;
        Save(keys);
    }

    internal static void Remove(int index)
    {
        var keys = Load().ToList();
        keys.RemoveAt(index);
        Save(keys);
    }

    private sealed record Window(string Label, double Remaining, long? ResetsAt);
    private static async Task<Window[]> QueryAsync(string key, CancellationToken token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "https://opencode.ai/zen/go/v1/usage");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        using var response = await Client.SendAsync(request, token);
        response.EnsureSuccessStatusCode();
        using var json = JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync(token));
        var usage = json.RootElement.GetProperty("usage");
        var windows = new List<Window>();
        foreach (var (field, label) in new[] { ("rolling", "5h"), ("weekly", "7d"), ("monthly", "月") })
        {
            if (!usage.TryGetProperty(field, out var period) || period.ValueKind == JsonValueKind.Null) continue;
            var used = period.GetProperty("percent").GetDouble();
            if (!double.IsFinite(used) || used is < 0 or > 100) throw new StoreException("invalidData");
            long? reset = period.TryGetProperty("resetsAt", out var value) && value.ValueKind == JsonValueKind.String &&
                value.TryGetDateTimeOffset(out var date) ? date.ToUnixTimeMilliseconds() : null;
            windows.Add(new(label, Math.Round(100 - used, 1), reset));
        }
        if (windows.Count == 0) throw new StoreException("invalidData");
        return windows.ToArray();
    }

    private static async Task<Window[]> ReadAccountAsync(string key)
    {
        try { return await QueryAsync(key, CancellationToken.None); }
        catch (Exception) { return []; } // An empty account is rendered as a query failure, never as zero quota.
    }

    internal static async Task<int> WriteQuotaAsync()
    {
        try
        {
            var rows = await Task.WhenAll(Load().Select(ReadAccountAsync));
            using var output = Console.OpenStandardOutput();
            await JsonSerializer.SerializeAsync(output, rows, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            return 0;
        }
        catch (Exception) { return 1; }
    }
}
