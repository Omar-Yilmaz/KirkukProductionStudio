using System.Text.Json;
using System.Text.Json.Serialization;
using CommunityToolkit.Mvvm.ComponentModel;
using KirkukProductionStudio.Core;
using KirkukProductionStudio.Core.Catalog;
using KirkukProductionStudio.Core.Models;

namespace KirkukProductionStudio.App.ViewModels;

public sealed partial class MainViewModel : ObservableObject
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    [ObservableProperty]
    private SimulationInputs _currentInputs;

    [ObservableProperty]
    private SimulationSnapshot _currentSnapshot;

    [ObservableProperty]
    private string _windowSubtitle = "University of Kirkuk — College of Engineering (Petroleum Engineering)";

    public MainViewModel()
    {
        _currentInputs = PresetCatalog.All[0].Inputs;
        _currentSnapshot = SimulationCoordinator.Run(_currentInputs);
    }

    public string BuildInitialPayloadJson()
    {
        var payload = new
        {
            type = "init",
            presets = PresetCatalog.All,
            explainers = ExplainerCatalog.All.ToDictionary(kv => kv.Key.ToString().ToLowerInvariant(), kv => kv.Value),
            snapshot = CurrentSnapshot
        };
        return JsonSerializer.Serialize(payload, JsonOpts);
    }

    public string ApplyPresetAndSerialize(string presetId)
    {
        var preset = PresetCatalog.All.FirstOrDefault(p => p.Id == presetId) ?? PresetCatalog.All[0];
        CurrentInputs = preset.Inputs;
        CurrentSnapshot = SimulationCoordinator.Run(CurrentInputs);
        return JsonSerializer.Serialize(new
        {
            type = "presetApplied",
            presetId = preset.Id,
            focusUnit = preset.FocusUnit.ToString(),
            snapshot = CurrentSnapshot
        }, JsonOpts);
    }

    public string UpdateInputsAndSerialize(JsonElement inputsElement)
    {
        var updated = inputsElement.Deserialize<SimulationInputs>(JsonOpts);
        if (updated != null)
        {
            CurrentInputs = updated;
            CurrentSnapshot = SimulationCoordinator.Run(CurrentInputs);
        }
        return JsonSerializer.Serialize(new
        {
            type = "state",
            snapshot = CurrentSnapshot
        }, JsonOpts);
    }
}
