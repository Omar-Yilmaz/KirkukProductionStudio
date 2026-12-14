namespace KirkukProductionStudio.Core.Models;

public enum IprModelKind
{
    DarcySaturated,
    VogelSaturated,
    VogelUndersaturated,
    StandingFlowEfficiency,
    WigginsThreePhase,
    FetkovichPowerLaw,
    KlinsClark,
    MuskatEvingerCase3,
    CommingledZonal,
    HorizontalWell
}

public enum VlpCorrelationKind
{
    BeggsBrill,
    PoettmannCarpenter,
    Ros,
    GilbertChart
}

public enum HorizontalCorrelationKind
{
    Borisov,
    GigerReissJourdan,
    Joshi,
    RenardDupuy
}

public enum UnitId
{
    Reservoir,
    Wellbore,
    WellheadChoke,
    FlowlineManifold,
    SeparatorTrain,
    TreaterDesalter,
    ProducedWater,
    GasConditioning,
    StorageLactExport
}

public sealed record CompositionComponent(
    string Symbol,
    string Name,
    double MoleFraction,
    double MolecularWeight,
    double TcR,
    double PcPsia,
    double AcentricFactor,
    double LiquidDensityLbFt3,
    double StandingBi,
    double StandingTbiR);

public sealed record FlowTestPoint(double RateStbd, double PwfPsi, double WaterCutPct = 0.0);

public sealed record ReservoirInputs
{
    public IprModelKind Model { get; init; } = IprModelKind.VogelUndersaturated;
    public HorizontalCorrelationKind HorizontalMethod { get; init; } = HorizontalCorrelationKind.Joshi;
    public double ReservoirPressurePsi { get; init; } = 3000.0;
    public double BubblePointPressurePsi { get; init; } = 2130.0;
    public double ProductivityIndex { get; init; } = 0.5;
    public bool UseDarcyProperties { get; init; } = false;
    public double PermeabilityMd { get; init; } = 65.0;
    public double NetPayFt { get; init; } = 20.0;
    public double DrainageRadiusFt { get; init; } = 666.0;
    public double WellboreRadiusFt { get; init; } = 0.30;
    public double SkinFactor { get; init; } = 0.0;
    public double FlowEfficiency { get; init; } = 1.0;
    public double WaterCutPct { get; init; } = 12.0;
    public double FutureReservoirPressurePsi { get; init; } = 2200.0;
    public double PresentKro { get; init; } = 1.0;
    public double? PresentBo { get; init; }
    public double? PresentMuo { get; init; }
    public double FutureKro { get; init; } = 0.66;
    public double FutureBo { get; init; } = 1.15;
    public double FutureMuo { get; init; } = 2.20;
    public double FetkovichN { get; init; } = 0.854;
    public double FetkovichC { get; init; } = 0.00079;
    public double HorizontalLengthFt { get; init; } = 2000.0;
    public double VerticalPermeabilityMd { get; init; } = 100.0;
    public double DrainageAreaAcres { get; init; } = 120.0;
    public double ReservoirTempF { get; init; } = 180.0;
    public double ApiGravity { get; init; } = 36.0;
    public double GasSpecificGravity { get; init; } = 0.78;
    public double SolutionGorScfStb { get; init; } = 650.0;
    public double? TestRateStbd { get; init; }
    public double? TestPwfPsi { get; init; }
    public IReadOnlyList<FlowTestPoint> MultiRateTests { get; init; } = Array.Empty<FlowTestPoint>();
}

public sealed record WellboreInputs
{
    public double TubingDepthFt { get; init; } = 6500.0;
    public double DeviationDeg { get; init; } = 90.0;
    public double TubingOdIn { get; init; } = 2.875;
    public double TubingIdIn { get; init; } = 2.441;
    public double GlrScfStb { get; init; } = 650.0;
    public double WaterSpecificGravity { get; init; } = 1.05;
    public VlpCorrelationKind VlpMethod { get; init; } = VlpCorrelationKind.BeggsBrill;
    public double? FixedWellheadPressurePsi { get; init; }
    public double? TargetPwfPsiOverride { get; init; }
}

public sealed record ChokeInputs
{
    public double OpeningPct { get; init; } = 56.0;
    public double BeanSize64thIn { get; init; } = 36.0;
    public double DischargeCoeff { get; init; } = 0.85;
}

public sealed record MidstreamInputs
{
    public double FlowlineLengthFt { get; init; } = 2500.0;
    public double FlowlineIdIn { get; init; } = 3.0;
    public double Api14ECFactor { get; init; } = 100.0;
    public double HpSeparatorPsia { get; init; } = 400.0;
    public double HpSeparatorTempF { get; init; } = 85.0;
    public double MpSeparatorPsia { get; init; } = 120.0;
    public double MpSeparatorTempF { get; init; } = 78.0;
    public double LpSeparatorPsia { get; init; } = 35.0;
    public double LpSeparatorTempF { get; init; } = 72.0;
    public double StockTankPsia { get; init; } = 14.7;
    public double StockTankTempF { get; init; } = 60.0;
    public double TreaterTempF { get; init; } = 145.0;
    public double WashWaterPct { get; init; } = 5.0;
    public double FeedSaltPtb { get; init; } = 48.0;
    public double HydrocycloneDeltaPPsi { get; init; } = 28.0;
    public double FeedOilInWaterPpm { get; init; } = 650.0;
    public double CompressorDischargePsia { get; init; } = 1150.0;
    public double TegCirculationGpm { get; init; } = 12.0;
    public double ExportPipelineLengthMiles { get; init; } = 18.0;
    public double ExportPipelineIdIn { get; init; } = 8.0;
    public double ExportTargetPsia { get; init; } = 350.0;
    public double C7PlusMw { get; init; } = 252.0;
    public double C7PlusSg { get; init; } = 0.8429;
    public bool UseIdealKValues { get; init; } = false;
    public IReadOnlyList<CompositionComponent> Composition { get; init; } = Array.Empty<CompositionComponent>();
}

public sealed record SimulationInputs
{
    public string ActivePresetId { get; init; } = "kirkuk-reference";
    public ReservoirInputs Reservoir { get; init; } = new();
    public WellboreInputs Wellbore { get; init; } = new();
    public ChokeInputs Choke { get; init; } = new();
    public MidstreamInputs Midstream { get; init; } = new();
}

public sealed record PvtPoint(
    double PressurePsi,
    double RsScfStb,
    double BoRbStb,
    double OilViscosityCp,
    double GasZFactor,
    double BgFt3Scf,
    double OilDensityLbFt3,
    double GasDensityLbFt3,
    double BubbleRadiusScale);

public sealed record PvtResult(
    double StandingPbPsi,
    double ActivePbPsi,
    double OilSpecificGravity,
    double ReservoirRsScfStb,
    double ReservoirBoRbStb,
    double ReservoirMuoCp,
    double UndersaturatedCoPerPsi,
    double SandfaceRsScfStb,
    double SandfaceBoRbStb,
    double SandfaceZFactor,
    double SandfaceBubbleIntensity,
    double SandfaceBubbleRadiusScale,
    double WellheadZFactor,
    double WellheadGasDensityLbFt3,
    IReadOnlyList<PvtPoint> Curve,
    double SandfaceMuoCp = 1.0,
    double SandfaceKro = 1.0,
    double SandfaceGasSatPct = 0.0,
    double ViscosityMultiplier = 1.0);

public sealed record CurvePoint(double Rate, double Pressure, double Secondary = 0.0);

public sealed record IprResult(
    IprModelKind Model,
    double EffectiveJ,
    double QobStbd,
    double QomaxStbd,
    double FutureQomaxStbd,
    double KlinsClarkD,
    double FetkovichN,
    double FetkovichC,
    double HorizontalJ,
    double HorizontalRateStbd,
    double CommingledOilJ,
    double CommingledOilPsPsig,
    double CommingledWaterJ,
    double CommingledWaterPsPsig,
    double ShutInCrossflowPsi,
    double ShutInCrossflowBwpd,
    IReadOnlyList<CurvePoint> PresentCurve,
    IReadOnlyList<CurvePoint> FutureCurve,
    IReadOnlyList<CurvePoint> OilZoneCurve,
    IReadOnlyList<CurvePoint> WaterZoneCurve);

public sealed record DepthPressurePoint(
    double DepthFt,
    double PressurePsi,
    double HydrostaticPsi,
    double FrictionPsi,
    double BubbleSizeScale,
    string FlowRegime = "1-Phase Liquid",
    double LiquidHoldup = 1.0,
    double GasVoidFraction = 0.0);

public sealed record VlpResult(
    VlpCorrelationKind Method,
    double WellheadPressurePsi,
    double CalculatedPwfAtOperatingRatePsi,
    double HydrostaticDropPsi,
    double FrictionDropPsi,
    double AccelerationDropPsi,
    double MixtureDensityLbFt3,
    double LiquidHoldup,
    IReadOnlyList<CurvePoint> VlpCurve,
    IReadOnlyList<DepthPressurePoint> TraverseProfile);

public sealed record NodalResult(
    double OperatingPwfPsi,
    double OperatingOilStbd,
    double OperatingWaterBwpd,
    double OperatingLiquidBpd,
    double OperatingGasMscfd,
    double WellheadPressurePsi,
    double DownstreamChokePsi,
    double SeparatorInletPsi,
    double JouleThomsonDeltaTF,
    double WellheadTempF,
    double ChokeCritRatio,
    bool IsCriticalChokeFlow,
    double DeltaP1ReservoirPsi,
    double DeltaP2SkinPsi,
    double DeltaP3BottomholePsi,
    double DeltaP4ScssvPsi,
    double DeltaP5ChokePsi,
    double DeltaP6FlowlinePsi,
    double DeltaP7InflowSummaryPsi,
    double DeltaP8VerticalLiftSummaryPsi,
    double DeltaP9SurfaceSummaryPsi,
    string BottleneckDiagnosis,
    string WellboreFlowRegime = "1-Phase Darcy Liquid",
    double WellboreGasVoidFraction = 0.0,
    double SlugIntensity = 0.0,
    double SlugFrequencyHz = 0.0);

public sealed record FlowlineManifoldResult(
    double ManifoldPressurePsia,
    double SeparatorInletPsia,
    double FlowlineDeltaPPsi,
    double EquivalentSepLengthFt,
    double EquivalentTotalLengthFt,
    double MixtureVelocityFps,
    double ErosionalVelocityFps,
    double ErosionalRatio,
    string FlowRegime,
    bool ErosionalWarning);

public sealed record SeparatorStageResult(
    string StageName,
    double PressurePsia,
    double TempF,
    double VaporMoleFraction,
    double LiquidMoleFraction,
    double GasRateMscfd,
    double OilRateStbd,
    double WaterRateBwpd,
    double LiquidLevelPct,
    double ResidenceTimeMin,
    double LiquidDensityLbFt3,
    double ApiGravity,
    IReadOnlyList<FlashComponentState> Components);

public sealed record FlashComponentState(string Symbol, double Z, double K, double X, double Y);

public sealed record OptimumPsepPoint(double FirstStagePsia, double StockTankApi, double OverallBo, double OverallRs);

public sealed record SeparatorTrainResult(
    IReadOnlyList<SeparatorStageResult> Stages,
    double OverallLiquidRecoveryMoleFrac,
    double OverallVaporMoleFrac,
    double OverallRsScfStb,
    double OverallBoRbStb,
    double StockTankApi,
    double StockTankDensityLbFt3,
    double TotalGasMscfd,
    double StockTankOilStbd,
    double OptimumFirstStagePsia,
    double OptimumStockTankApi,
    IReadOnlyList<OptimumPsepPoint> OptimumSweep);

public sealed record TreaterDesalterResult(
    double InletOilBpd,
    double InletBswPct,
    double OutletBswPct,
    double HeaterTempF,
    double HeatDutyMMBtuHr,
    double SaltInPtb,
    double SaltOutPtb,
    double EmulsionViscosityCp,
    double WashWaterBwpd,
    bool SpecMet,
    double HpResidenceTimeMin = 0.0,
    double StokesSettlingVelocityFps = 0.0);

public sealed record ProducedWaterResult(
    double WaterRateBwpd,
    double OilInWaterInPpm,
    double OilInWaterOutPpm,
    double SkimEfficiencyPct,
    double HydrocycloneDeltaPPsi,
    double RecoveredSkimOilBpd,
    bool ReinjectionSpecMet);

public sealed record GasConditioningResult(
    double InletGasMscfd,
    double ScrubberCondensateBpd,
    double SuctionPressurePsia,
    double DischargePressurePsia,
    int CompressionStages,
    double CompressorPowerHp,
    double OutletTempF,
    double TegWaterInLbMmscf,
    double TegWaterOutLbMmscf,
    double TegCirculationGpm,
    bool PipelineGasSpecMet,
    double HpSuctionPressurePsia = 0.0,
    double LpToMpPowerHp = 0.0,
    double MpToHpPowerHp = 0.0,
    double HpToSalesPowerHp = 0.0);

public sealed record StorageLactExportResult(
    double TankFeedStbd,
    double TankLevelPct,
    double TankCapacityBbl,
    double VaporRecoveryMscfd,
    double LactNetStandardOilStbd,
    double LactMeterFactor,
    double ExportPumpHeadPsi,
    double ExportPumpPowerHp,
    double ExportPipelineInletPsia,
    double ExportPipelineOutletPsia,
    double ExportPipelineDeltaPPsi,
    bool CustodyTransferSpecMet);

public sealed record MidstreamResult(
    FlowlineManifoldResult Flowline,
    SeparatorTrainResult SeparatorTrain,
    TreaterDesalterResult TreaterDesalter,
    ProducedWaterResult ProducedWater,
    GasConditioningResult GasConditioning,
    StorageLactExportResult StorageLactExport);

public sealed record PlantAlarm(string Code, UnitId Unit, string Severity, string TitleEn, string TitleAr);

public sealed record SimulationSnapshot(
    SimulationInputs Inputs,
    PvtResult Pvt,
    IprResult Ipr,
    VlpResult Vlp,
    NodalResult Nodal,
    MidstreamResult Midstream,
    IReadOnlyList<PlantAlarm> Alarms);

public sealed record PresetDefinition(
    string Id,
    string Category,
    string SourceCitation,
    string Title,
    string Subtitle,
    string ExpectedSummary,
    SimulationInputs Inputs,
    UnitId FocusUnit = UnitId.Reservoir);

public sealed record FormulaItem(string LabelEn, string LabelAr, string Latex);

public sealed record ExplainerDefinition(
    UnitId Unit,
    string Code,
    string NameEn,
    string NameAr,
    string Citation,
    string MechanismEn,
    string MechanismAr,
    IReadOnlyList<FormulaItem> Equations);
