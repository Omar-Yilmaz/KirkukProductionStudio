using System.ComponentModel;
using System.IO;
using System.Text.Json;
using System.Windows;
using KirkukProductionStudio.App.Services;
using KirkukProductionStudio.App.ViewModels;
using Microsoft.Web.WebView2.Core;

namespace KirkukProductionStudio.App;

public partial class MainWindow : Window
{
    private readonly MainViewModel _vm = new();
    private readonly string? _qaShotsDir;
    private bool _qaRan;

    public MainWindow(string? qaShotsDir = null)
    {
        _qaShotsDir = qaShotsDir;
        InitializeComponent();
        DataContext = _vm;
        Loaded += OnWindowLoaded;
        Closing += OnWindowClosing;
    }

    private async void OnWindowLoaded(object sender, RoutedEventArgs e)
    {
        try
        {
            string wwwrootDir = EmbeddedAssetExtractor.EnsureAssetsExtracted();
            string userDataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "KirkukProductionStudio",
                "WebView2Data");
            Directory.CreateDirectory(userDataDir);

            var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
            await StudioWebView.EnsureCoreWebView2Async(env);

            var core = StudioWebView.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;

            core.SetVirtualHostNameToFolderMapping(
                "kirkuk.studio",
                wwwrootDir,
                CoreWebView2HostResourceAccessKind.Allow);

            core.WebMessageReceived += OnWebMessageReceived;
            core.NavigationCompleted += OnNavigationCompleted;
            StudioWebView.Source = new Uri("https://kirkuk.studio/index.html");
        }
        catch (Exception ex)
        {
            BootStatusText.Text = $"Startup Error: {ex.Message}";
            MessageBox.Show(this, $"Failed to initialize offline WebView2 runtime:\n{ex.Message}", "Startup Error", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private void OnNavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (!e.IsSuccess)
        {
            BootStatusText.Text = $"Navigation failed: {e.WebErrorStatus}";
            return;
        }
        StudioWebView.Visibility = Visibility.Visible;
        BootSplash.Visibility = Visibility.Collapsed;
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            if (!doc.RootElement.TryGetProperty("type", out var typeProp)) return;
            string msgType = typeProp.GetString() ?? "";

            switch (msgType)
            {
                case "ready":
                    StudioWebView.CoreWebView2.PostWebMessageAsJson(_vm.BuildInitialPayloadJson());
                    if (!string.IsNullOrWhiteSpace(_qaShotsDir) && !_qaRan)
                    {
                        _qaRan = true;
                        await RunQaCapturesAsync(_qaShotsDir);
                    }
                    break;

                case "applyPreset":
                    if (doc.RootElement.TryGetProperty("presetId", out var pidProp))
                    {
                        string pid = pidProp.GetString() ?? "";
                        StudioWebView.CoreWebView2.PostWebMessageAsJson(_vm.ApplyPresetAndSerialize(pid));
                    }
                    break;

                case "updateInputs":
                    if (doc.RootElement.TryGetProperty("payload", out var payProp))
                    {
                        StudioWebView.CoreWebView2.PostWebMessageAsJson(_vm.UpdateInputsAndSerialize(payProp));
                    }
                    break;

                case "exportCsv":
                    if (doc.RootElement.TryGetProperty("csv", out var csvProp))
                    {
                        string fileName = doc.RootElement.TryGetProperty("fileName", out var fnProp)
                            ? (fnProp.GetString() ?? "Kirkuk_Vogel_IPR_Report.csv")
                            : "Kirkuk_Vogel_IPR_Report.csv";
                        string csvText = csvProp.GetString() ?? "";
                        var dlg = new Microsoft.Win32.SaveFileDialog
                        {
                            Title = "Export IPR & Nodal Engineering Report (CSV)",
                            Filter = "CSV files (*.csv)|*.csv|All files (*.*)|*.*",
                            FileName = fileName,
                            DefaultExt = ".csv"
                        };
                        if (dlg.ShowDialog(this) == true)
                        {
                            File.WriteAllText(dlg.FileName, csvText, new System.Text.UTF8Encoding(true));
                        }
                    }
                    break;
            }
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine($"Bridge error: {ex}");
        }
    }

    private async Task RunQaCapturesAsync(string outDir)
    {
        Directory.CreateDirectory(outDir);
        var core = StudioWebView.CoreWebView2;
        var failedRequests = new List<string>();
        void OnResourceResponse(object? s, CoreWebView2WebResourceResponseReceivedEventArgs ev)
        {
            if (ev.Response.StatusCode >= 400)
            {
                failedRequests.Add($"{ev.Response.StatusCode} {ev.Request.Uri}");
            }
        }
        core.WebResourceResponseReceived += OnResourceResponse;

        async Task Snap(string fileName, string script, int waitMs = 450)
        {
            await core.ExecuteScriptAsync(script);
            await Task.Delay(waitMs);
            await using var fs = File.Create(Path.Combine(outDir, fileName));
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
        }

        await Task.Delay(700);
        for (int i = 0; i < 40; i++)
        {
            string readyJson = await core.ExecuteScriptAsync("window.__STUDIO_QA__.areModelsReady()");
            if (string.Equals(readyJson, "true", StringComparison.OrdinalIgnoreCase)) break;
            await Task.Delay(100);
        }

        await Snap("01_dark_3d_hero.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setView('3d'); window.__STUDIO_QA__.setRails(true, false); window.__STUDIO_QA__.focusCam('full');", 650);
        await Snap("01b_light_3d_hero.png", "window.__STUDIO_QA__.setTheme('light'); window.__STUDIO_QA__.setView('3d'); window.__STUDIO_QA__.setRails(true, false); window.__STUDIO_QA__.focusCam('full');", 650);
        await Snap("02_light_3d_explainer_ar.png", "window.__STUDIO_QA__.setTheme('light'); window.__STUDIO_QA__.selectUnit('separatorTrain'); window.__STUDIO_QA__.setLang('ar'); window.__STUDIO_QA__.setRails(true, true);");
        await Snap("02a_dark_3d_wellbore.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setView('3d'); window.__STUDIO_QA__.selectUnit('reservoir'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.focusCam('reservoir');", 750);
        await Snap("02b_dark_3d_wellhead_open80.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setView('3d'); window.__STUDIO_QA__.selectUnit('wellheadChoke'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.focusCam('choke'); window.__STUDIO_QA__.setChoke(80);", 750);
        string chokeOpenJson = await core.ExecuteScriptAsync("window.__STUDIO_QA__.get3dDebug()");
        await Snap("02c_light_3d_wellhead_open15.png", "window.__STUDIO_QA__.setTheme('light'); window.__STUDIO_QA__.setChoke(15);", 750);
        string chokeClosedJson = await core.ExecuteScriptAsync("window.__STUDIO_QA__.get3dDebug()");
        await Snap("02d_dark_3d_gas_flare.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setChoke(56); window.__STUDIO_QA__.selectUnit('gasConditioning'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.focusCam('flare');", 750);
        await Snap("02e_dark_3d_separators_preset.png", "window.__STUDIO_QA__.selectUnit('separatorTrain'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.focusCam('separators');", 750);
        await Snap("02f_dark_3d_sep1_cutaway_open80.png", "window.__STUDIO_QA__.setChoke(80); window.__STUDIO_QA__.setCamPose([-3.1, 1.95, 5.05], [-3.1, 1.72, 0.4]);", 750);
        string sepOpenJson = await core.ExecuteScriptAsync("window.__STUDIO_QA__.get3dDebug()");
        await Snap("02g_dark_3d_sep1_cutaway_open15.png", "window.__STUDIO_QA__.setChoke(15); window.__STUDIO_QA__.setCamPose([-3.1, 1.95, 5.05], [-3.1, 1.72, 0.4]);", 750);
        string sepClosedJson = await core.ExecuteScriptAsync("window.__STUDIO_QA__.get3dDebug()");
        await Snap("02h_dark_3d_treater.png", "window.__STUDIO_QA__.setChoke(56); window.__STUDIO_QA__.selectUnit('treaterDesalter'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.focusCam('treater');", 750);
        await Snap("02i_dark_3d_export.png", "window.__STUDIO_QA__.selectUnit('storageLactExport'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.focusCam('export');", 750);
        await Snap("02j_dark_3d_flare_closeup.png", "window.__STUDIO_QA__.selectUnit('gasConditioning'); window.__STUDIO_QA__.setRails(false, false); window.__STUDIO_QA__.setCamPose([10.8, 11.4, -3.2], [8.5, 12.1, -7.8]);", 550);
        await core.ExecuteScriptAsync("window.__STUDIO_QA__.focusCam('full');");
        await Snap("03_dark_2d_study.png", "window.__STUDIO_QA__.applyPreset('pe9-cw1-q1'); window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setLang('en'); window.__STUDIO_QA__.setView('2d'); window.__STUDIO_QA__.selectUnit('wellheadChoke'); window.__STUDIO_QA__.setRails(true, true);", 550);
        await Snap("04_light_2d_study.png", "window.__STUDIO_QA__.setTheme('light'); window.__STUDIO_QA__.setView('2d'); window.__STUDIO_QA__.setRails(true, false);");
        await Snap("05_dark_ipr_nodal.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setView('ipr'); window.__STUDIO_QA__.setRails(true, false); window.__STUDIO_QA__.setTargetPwf(950);", 500);
        await Snap("06_light_pvt_pb.png", "window.__STUDIO_QA__.setTheme('light'); window.__STUDIO_QA__.setView('pvt'); window.__STUDIO_QA__.setRails(true, false);");
        await Snap("07_dark_separator_flash.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.applyPreset('tarek-ex15-6'); window.__STUDIO_QA__.setView('separator');", 550);
        await Snap("08_dark_presets_modal.png", "window.__STUDIO_QA__.setView('3d'); window.__STUDIO_QA__.openPresets(true);", 300);
        await core.ExecuteScriptAsync("window.__STUDIO_QA__.openPresets(false); window.__STUDIO_QA__.applyPreset('pe9-cw1-q1');");
        await Task.Delay(250);
        await Snap("09_dark_2d_sandface_zoom.png", "window.__STUDIO_QA__.setTheme('dark'); window.__STUDIO_QA__.setView('2d'); window.__STUDIO_QA__.setRails(true, false); window.__STUDIO_QA__.setSandfaceZoom(true); window.__STUDIO_QA__.pulsePb();", 650);
        await core.ExecuteScriptAsync("window.__STUDIO_QA__.setSandfaceZoom(false); window.__STUDIO_QA__.applyPreset('kirkuk-reference');");
        await Task.Delay(250);
        await Snap("10_light_ipr_flow_slug.png", "window.__STUDIO_QA__.setTheme('light'); window.__STUDIO_QA__.setView('ipr'); window.__STUDIO_QA__.setRails(true, false); window.__STUDIO_QA__.setTargetPwf(1250);", 600);

        string lastErrJson = await core.ExecuteScriptAsync("window.__STUDIO_QA__.getLastError()");
        core.WebResourceResponseReceived -= OnResourceResponse;
        string reportJson = JsonSerializer.Serialize(new
        {
            lastJsError = JsonSerializer.Deserialize<string?>(lastErrJson),
            failedResources = failedRequests,
            chokeOpen80 = JsonSerializer.Deserialize<JsonElement>(chokeOpenJson),
            chokeOpen15 = JsonSerializer.Deserialize<JsonElement>(chokeClosedJson),
            sepOpen80 = JsonSerializer.Deserialize<JsonElement>(sepOpenJson),
            sepOpen15 = JsonSerializer.Deserialize<JsonElement>(sepClosedJson)
        }, new JsonSerializerOptions { WriteIndented = true });
        await File.WriteAllTextAsync(Path.Combine(outDir, "qa_status.json"), reportJson);

        Close();
    }

    private void OnWindowClosing(object? sender, CancelEventArgs e)
    {
        try
        {
            if (StudioWebView.CoreWebView2 != null)
            {
                StudioWebView.CoreWebView2.WebMessageReceived -= OnWebMessageReceived;
                StudioWebView.CoreWebView2.NavigationCompleted -= OnNavigationCompleted;
            }
            StudioWebView.Dispose();
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine($"Dispose error: {ex}");
        }
    }
}
