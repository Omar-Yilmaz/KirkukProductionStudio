using System.Windows;

namespace KirkukProductionStudio.App;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        string? qaShotsDir = null;
        for (int i = 0; i < e.Args.Length - 1; i++)
        {
            if (string.Equals(e.Args[i], "--qa-shots", StringComparison.OrdinalIgnoreCase))
            {
                qaShotsDir = e.Args[i + 1];
                break;
            }
        }

        var win = new MainWindow(qaShotsDir);
        MainWindow = win;
        win.Show();
    }
}
