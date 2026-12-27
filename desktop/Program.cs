using System.Diagnostics;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class EditorWindow : Form
{
    private const string Host = "editmii.local";
    private const string Home = "https://" + Host + "/index.html";
    private const int FileLimit = 2_000_000;
    private const int Checksum = 0x1f1de;
    private const int RecordsEnd = 4 + 100 * 74;
    private const int WebViewInvalidState = unchecked((int)0x8007139F);
    private static readonly string DefaultDatabase = Path.Combine(
        AppContext.BaseDirectory, @"UserData\NAND\shared2\menu\FaceLib\RFL_DB.dat");

    private WebView2 webView = new() { Dock = DockStyle.Fill };
    private readonly Dictionary<Guid, (string Path, byte[] Bytes)> databases = [];
    private bool closing;

    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        using var window = new EditorWindow();
        Application.Run(window);
    }

    private EditorWindow()
    {
        Text = "EditMii · Wii";
        Width = 1200;
        Height = 840;
        MinimumSize = new Size(420, 540);
        Controls.Add(webView);
        Shown += async (_, _) => await LoadEditor();
        FormClosing += ConfirmClose;
    }

    private async Task LoadEditor()
    {
        try
        {
            var assembly = Assembly.GetExecutingAssembly();
            string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EditMii");
            string assets = Path.Combine(data, "Web", assembly.ManifestModule.ModuleVersionId.ToString("N"));
            if (!Directory.Exists(assets))
            {
                string staging = assets + "." + Guid.NewGuid().ToString("N");
                Directory.CreateDirectory(staging);
                try
                {
                    using var zip = new ZipArchive(assembly.GetManifestResourceStream("EditMii.Web.zip")!);
                    zip.ExtractToDirectory(staging);
                    try { Directory.Move(staging, assets); }
                    catch (IOException) when (Directory.Exists(assets)) { }
                }
                finally { if (Directory.Exists(staging)) Directory.Delete(staging, true); }
            }

            try { await InitializeWebView(Path.Combine(data, "Browser")); }
            catch (COMException error) when (error.HResult == WebViewInvalidState)
            {
                // Another WebView process can have the shared profile open with incompatible options.
                Controls.Remove(webView);
                webView.Dispose();
                webView = new WebView2 { Dock = DockStyle.Fill };
                Controls.Add(webView);
                await InitializeWebView(Path.Combine(data, "Browser-Recovery"));
            }
            var browser = webView.CoreWebView2;
            browser.SetVirtualHostNameToFolderMapping(Host, assets, CoreWebView2HostResourceAccessKind.Deny);
            browser.NavigationStarting += (_, args) => args.Cancel = args.Uri != Home;
            browser.NewWindowRequested += (_, args) => args.Handled = true;
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.AreDevToolsEnabled = false;
            browser.WebMessageReceived += ReceiveMessage;
            using var script = new StreamReader(assembly.GetManifestResourceStream("EditMii.Bridge.js")!);
            await browser.AddScriptToExecuteOnDocumentCreatedAsync(await script.ReadToEndAsync());
            browser.Navigate(Home);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show(this, "Instala Microsoft Edge WebView2 Runtime y vuelve a abrir EditMii.", Text);
            Close();
        }
        catch (COMException error) when (error.HResult == WebViewInvalidState)
        {
            MessageBox.Show(this, "WebView2 no pudo abrir el perfil (0x8007139F). Cierra las otras ventanas de EditMii y vuelve a abrirlo.",
                Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
        catch (Exception error)
        {
            MessageBox.Show(this, error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private async Task InitializeWebView(string profile)
    {
        var env = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
        await webView.EnsureCoreWebView2Async(env);
    }

    private void ReceiveMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Home) return;
        int id = 0;
        try
        {
            using var json = JsonDocument.Parse(args.WebMessageAsJson);
            var request = json.RootElement;
            id = request.GetProperty("id").GetInt32();
            object? result = request.GetProperty("method").GetString() switch
            {
                "startup" => File.Exists(DefaultDatabase) ? ReadFile(DefaultDatabase) : null,
                "open" => PickFile(),
                "drop" when args.AdditionalObjects.Count == 1 && args.AdditionalObjects[0] is CoreWebView2File file
                    => ReadFile(file.Path),
                "write" => SaveDatabase(request.GetProperty("token").GetGuid(),
                    Convert.FromBase64String(request.GetProperty("base64").GetString()!)),
                _ => throw new InvalidOperationException("Operación de archivo no válida.")
            };
            Respond(new { id, result });
        }
        catch (Exception error) { Respond(new { id, error = error.Message }); }
    }

    private void Respond(object reply) => webView.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(reply));

    private object? PickFile()
    {
        using var picker = new OpenFileDialog
        {
            Filter = "Archivos Wii (*.dat;*.rcd;*.mii;*.rsd;*.miigx;*.mae)|*.dat;*.rcd;*.mii;*.rsd;*.miigx;*.mae|Todos (*.*)|*.*"
        };
        return picker.ShowDialog(this) == DialogResult.OK ? ReadFile(picker.FileName) : null;
    }

    private object ReadFile(string path)
    {
        path = Path.GetFullPath(path);
        var bytes = ReadBytes(path);
        if (bytes.AsSpan().StartsWith("RNOD"u8))
        {
            ValidateDatabase(bytes);
            Guid token = Guid.NewGuid();
            databases[token] = (path, bytes);
            return new { name = path, base64 = Convert.ToBase64String(bytes), token };
        }
        return new { name = Path.GetFileName(path), base64 = Convert.ToBase64String(bytes) };
    }

    private static byte[] ReadBytes(string path)
    {
        using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (file.Length > FileLimit) throw new IOException("El archivo supera el tamaño permitido.");
        byte[] bytes = new byte[file.Length];
        file.ReadExactly(bytes);
        return bytes;
    }

    private bool SaveDatabase(Guid token, byte[] next)
    {
        if (!databases.TryGetValue(token, out var source)) throw new IOException("Base de datos no abierta.");
        ValidateDatabase(next);
        var (path, original) = source;
        if (next.Length != original.Length || !next.AsSpan(RecordsEnd, Checksum - RecordsEnd)
                .SequenceEqual(original.AsSpan(RecordsEnd, Checksum - RecordsEnd)) ||
            !next.AsSpan(Checksum + 2).SequenceEqual(original.AsSpan(Checksum + 2)))
            throw new IOException("La edición intentó cambiar datos fuera de los slots oficiales.");

        CheckEmulator();
        using var databaseLock = new FileStream(path + ".lock", FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
        string temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        string backup = path + ".editmii.bak";
        try
        {
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                stream.Write(next);
                stream.Flush(flushToDisk: true);
            }
            if (!ReadBytes(path).AsSpan().SequenceEqual(original))
                throw new IOException("La base ha cambiado en disco. Descarga tu copia y vuelve a abrir la base.");
            CheckEmulator();
            File.Replace(temporary, path, backup);
            databases[token] = (path, next);
            return true;
        }
        finally { File.Delete(temporary); }
    }

    private static void CheckEmulator()
    {
        foreach (var name in new[] { "RetroRewind", "Dolphin", "DolphinQt", "DolphinWx", "DolphinTool" })
        {
            var processes = Process.GetProcessesByName(name);
            foreach (var process in processes) process.Dispose();
            if (processes.Length > 0) throw new IOException("Cierra Retro Rewind o Dolphin antes de guardar.");
        }
    }

    private static void ValidateDatabase(byte[] bytes)
    {
        if (bytes.Length < Checksum + 2 || !bytes.AsSpan().StartsWith("RNOD"u8) ||
            !bytes.AsSpan(0x1d00).StartsWith("RNHD"u8))
            throw new IOException("No es una base RFL de Wii compatible.");
        ushort crc = 0;
        foreach (byte value in bytes.AsSpan(0, Checksum + 2))
        {
            crc ^= (ushort)(value << 8);
            for (int bit = 0; bit < 8; bit++)
                crc = (ushort)((crc << 1) ^ ((crc & 0x8000) != 0 ? 0x1021 : 0));
        }
        if (crc != 0) throw new IOException("CRC incorrecto en la base de datos.");
    }

    private async void ConfirmClose(object? sender, FormClosingEventArgs args)
    {
        if (closing || webView.CoreWebView2 is null) return;
        args.Cancel = true;
        try
        {
            string dirty = await webView.CoreWebView2.ExecuteScriptAsync("window.editor?.dirty === true");
            if (dirty == "true" && MessageBox.Show(this, "Hay cambios sin guardar. ¿Cerrar igualmente?",
                    Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
        }
        catch (InvalidOperationException) { }
        closing = true;
        Close();
    }
}
