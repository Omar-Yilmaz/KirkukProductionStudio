using KirkukProductionStudio.Core;
using KirkukProductionStudio.Core.Catalog;
using KirkukProductionStudio.Core.Models;
using KirkukProductionStudio.Core.Physics;
using Xunit;

namespace KirkukProductionStudio.Tests;

public class PetroleumPhysicsTests
{
    [Fact]
    public void PE9_CW1_Q1_SaturatedVogel_MatchesAnalyticalValues()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe9-cw1-q1");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.InRange(snap.Ipr.QomaxStbd, 1730.0, 1736.0);
        double qAt750 = snap.Ipr.QomaxStbd * (1.0 - 0.2 * (750.0 / 2300.0) - 0.8 * Math.Pow(750.0 / 2300.0, 2));
        Assert.InRange(qAt750, 1470.0, 1475.0);
    }

    [Fact]
    public void PE10_CW2_UndersaturatedTestAbovePb_MatchesExactValues()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe10-cw2");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.Equal(0.50, snap.Ipr.EffectiveJ, 3);
        Assert.Equal(435.0, snap.Ipr.QobStbd, 2);
        Assert.InRange(snap.Ipr.QomaxStbd, 1026.0, 1027.5);
    }

    [Fact]
    public void PE11_CW3_Q1_UndersaturatedTestBelowPb_MatchesExactValues()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe11-cw3-q1");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.InRange(snap.Ipr.EffectiveJ, 0.499, 0.501);
        Assert.InRange(snap.Ipr.QobStbd, 434.5, 435.5);
        Assert.InRange(snap.Ipr.QomaxStbd, 1026.0, 1027.5);
    }

    [Fact]
    public void PE12_CW4_StandingFutureIPR_MatchesPresentAndFutureAof()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe12-cw4-standing");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.InRange(snap.Ipr.QomaxStbd, 1825.0, 1833.0);
        Assert.InRange(snap.Ipr.FutureQomaxStbd, 1015.0, 1045.0);
    }

    [Fact]
    public void PE13_CW5_WigginsPresentAndFuture_MatchesExactValues()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe13-cw5-wiggins");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.InRange(snap.Ipr.QomaxStbd, 1261.0, 1267.0);
        Assert.InRange(snap.Ipr.FutureQomaxStbd, 985.0, 993.0);
    }

    [Fact]
    public void PE14_Ex1_DarcyProductivityIndex_Matches042()
    {
        var res = PresetCatalog.All.First(p => p.Id == "pe14-ex1-darcy").Inputs.Reservoir;
        double j = IprEngine.ComputeDarcyProductivityIndex(res, 2.4, 1.4);
        Assert.InRange(j, 0.41, 0.43);
    }

    [Fact]
    public void PE15_CW8_FetkovichFourPointFit_ProducesValidExponentAndDecline()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe15-cw8-fetkovich");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.InRange(snap.Ipr.FetkovichN, 0.72, 0.96);
        Assert.True(snap.Ipr.QomaxStbd > 800.0);
        Assert.True(snap.Ipr.FutureQomaxStbd < snap.Ipr.QomaxStbd * 0.35);
    }

    [Fact]
    public void PE16_KlinsClark_ExponentAndMonotonicIpr()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe16-klins-clark");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.True(snap.Ipr.KlinsClarkD > 2.5);
        for (int i = 1; i < snap.Ipr.PresentCurve.Count; i++)
        {
            Assert.True(snap.Ipr.PresentCurve[i].Rate >= snap.Ipr.PresentCurve[i - 1].Rate);
            Assert.True(snap.Ipr.PresentCurve[i].Pressure <= snap.Ipr.PresentCurve[i - 1].Pressure);
        }
    }

    [Fact]
    public void PE17_CW7_CommingledZonalCrossflow_MatchesReference()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "pe17-cw7-commingled");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.InRange(snap.Ipr.CommingledOilPsPsig, 1340.0, 1410.0);
        Assert.InRange(snap.Ipr.CommingledWaterPsPsig, 2480.0, 2580.0);
        Assert.InRange(snap.Ipr.ShutInCrossflowPsi, 1650.0, 1740.0);
        Assert.InRange(snap.Ipr.ShutInCrossflowBwpd, 24.0, 31.0);
    }

    [Fact]
    public void PE19_CW8_GilbertVerticalLift_BracketsClassroomSolutions()
    {
        double pwf1 = VlpFlowlineChokeEngine.GilbertWorkingChartEstimatePwf(1.995, 100.0, 1000.0, 13000.0, 200.0);
        Assert.InRange(pwf1, 1600.0, 2350.0);

        double thp2 = VlpFlowlineChokeEngine.GilbertWorkingChartSolveThp(1.995, 600.0, 400.0, 8000.0, 2200.0);
        Assert.InRange(thp2, 360.0, 720.0);
    }

    [Fact]
    public void PE20_CW9_HorizontalFlowline_BeggsBrillMatchesPhysicsAndSensitivity()
    {
        var res = new ReservoirInputs { ApiGravity = 35, GasSpecificGravity = 0.72, SolutionGorScfStb = 1000, BubblePointPressurePsi = 2000, WaterCutPct = 0 };
        var q1 = VlpFlowlineChokeEngine.ComputeHorizontalFlowline(
            new MidstreamInputs { FlowlineLengthFt = 2500, FlowlineIdIn = 3.0 },
            res, 1000.0, 1000.0, 100.0);
        Assert.InRange(q1.ManifoldPressurePsia, 130.0, 215.0);
        Assert.True(q1.FlowlineDeltaPPsi > 25.0);

        var q2 = VlpFlowlineChokeEngine.ComputeHorizontalFlowline(
            new MidstreamInputs { FlowlineLengthFt = 2400, FlowlineIdIn = 4.0 },
            res, 1000.0, 5000.0, 100.0);
        Assert.InRange(q2.ManifoldPressurePsia, 135.0, 250.0);

        var qTight = VlpFlowlineChokeEngine.ComputeHorizontalFlowline(
            new MidstreamInputs { FlowlineLengthFt = 2500, FlowlineIdIn = 2.0 },
            res, 1000.0, 1000.0, 100.0);
        Assert.True(qTight.FlowlineDeltaPPsi > q1.FlowlineDeltaPPsi);
    }

    [Fact]
    public void Tarek_Ex7_11_Case3_MatchesExactValues()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "tarek-ex7-11");
        var snap = SimulationCoordinator.Run(preset.Inputs);

        Assert.Equal(0.70, snap.Ipr.EffectiveJ, 3);
        Assert.Equal(560.0, snap.Ipr.QobStbd, 2);
        Assert.Equal(1680.0, snap.Ipr.QomaxStbd, 2);
    }

    [Fact]
    public void Tarek_Ex7_12_HorizontalWell_MatchesAllFourCorrelations()
    {
        var baseRes = PresetCatalog.All.First(p => p.Id == "tarek-ex7-12").Inputs.Reservoir;
        const double muo = 0.9, bo = 1.2, dp = 500.0;

        double qBorisov = IprEngine.ComputeHorizontalJ(baseRes with { HorizontalMethod = HorizontalCorrelationKind.Borisov }, muo, bo) * dp;
        double qGiger = IprEngine.ComputeHorizontalJ(baseRes with { HorizontalMethod = HorizontalCorrelationKind.GigerReissJourdan }, muo, bo) * dp;
        double qJoshi = IprEngine.ComputeHorizontalJ(baseRes with { HorizontalMethod = HorizontalCorrelationKind.Joshi }, muo, bo) * dp;
        double qRenard = IprEngine.ComputeHorizontalJ(baseRes with { HorizontalMethod = HorizontalCorrelationKind.RenardDupuy }, muo, bo) * dp;

        Assert.InRange(qBorisov, 18400.0, 19000.0); // Tarek Ex 7-12: 18,700
        Assert.InRange(qGiger,   21900.0, 22600.0); // Tarek Ex 7-12: 22,286
        Assert.InRange(qJoshi,   17600.0, 18300.0); // Exact Joshi Eq 7-56 (reh/halfL)^4 -> 17,931 STB/d
        Assert.InRange(qRenard,  18200.0, 18900.0); // Exact Renard-Dupuy with (reh/halfL)^4 -> 18,509 STB/d
    }

    [Fact]
    public void Tarek_Ex15_1_RachfordRiceIdealFlash_MatchesExactSolution()
    {
        var z = new[] { 0.20, 0.10, 0.10, 0.20, 0.20, 0.20 };
        var k = new[] { 3.80, 1.444, 1.032, 0.4088, 0.3114, 0.09912 };
        var (nv, nl, x, y) = MidstreamEngine.SolveRachfordRice(z, k);

        Assert.Equal(0.1086368, nv, 5);
        Assert.Equal(0.8913632, nl, 5);
        Assert.Equal(1.0, x.Sum(), 6);
        Assert.Equal(1.0, y.Sum(), 6);
    }

    [Fact]
    public void Tarek_Ex15_6_ThreeStageSeparator_MatchesHandbookResults()
    {
        var preset = PresetCatalog.All.First(p => p.Id == "tarek-ex15-6");
        var snap = SimulationCoordinator.Run(preset.Inputs);
        var sep = snap.Midstream.SeparatorTrain;

        Assert.Equal(4, sep.Stages.Count);
        Assert.InRange(sep.OverallLiquidRecoveryMoleFrac, 0.45, 0.52); // 0.4855
        Assert.InRange(sep.StockTankApi, 39.5, 44.0);                  // 41.9
        Assert.InRange(sep.OverallRsScfStb, 510.0, 640.0);             // 573.0
        Assert.InRange(sep.OverallBoRbStb, 1.25, 1.40);                // 1.325
        Assert.True(sep.OptimumSweep.Count >= 10);
        Assert.True(sep.OptimumStockTankApi >= sep.StockTankApi - 0.01);
    }

    [Fact]
    public void ChokeThrottling_DrivesUpstreamAndAllMidstreamUnits()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;
        var openSnap = SimulationCoordinator.Run(baseInputs with { Choke = new ChokeInputs { OpeningPct = 82, BeanSize64thIn = 53.2 } });
        var pinchedSnap = SimulationCoordinator.Run(baseInputs with { Choke = new ChokeInputs { OpeningPct = 18, BeanSize64thIn = 14.8 } });

        Assert.True(openSnap.Nodal.OperatingOilStbd > pinchedSnap.Nodal.OperatingOilStbd * 1.35);
        Assert.True(pinchedSnap.Nodal.WellheadPressurePsi > openSnap.Nodal.WellheadPressurePsi);
        Assert.True(pinchedSnap.Nodal.DeltaP5ChokePsi > openSnap.Nodal.DeltaP5ChokePsi);
        Assert.True(openSnap.Midstream.SeparatorTrain.StockTankOilStbd > pinchedSnap.Midstream.SeparatorTrain.StockTankOilStbd);
        Assert.True(openSnap.Midstream.GasConditioning.CompressorPowerHp > pinchedSnap.Midstream.GasConditioning.CompressorPowerHp);
        Assert.True(openSnap.Midstream.StorageLactExport.LactNetStandardOilStbd > pinchedSnap.Midstream.StorageLactExport.LactNetStandardOilStbd);
    }

    [Fact]
    public void AllPresets_RunCleanlyWithFiniteOutputsAndExplainersCovered()
    {
        foreach (var preset in PresetCatalog.All)
        {
            var snap = SimulationCoordinator.Run(preset.Inputs);
            Assert.False(double.IsNaN(snap.Nodal.OperatingOilStbd));
            Assert.False(double.IsInfinity(snap.Nodal.OperatingPwfPsi));
            Assert.True(snap.Ipr.PresentCurve.Count > 10);
            Assert.True(snap.Vlp.TraverseProfile.Count > 10);
            Assert.Equal(4, snap.Midstream.SeparatorTrain.Stages.Count);
        }

        foreach (UnitId uid in Enum.GetValues<UnitId>())
        {
            Assert.True(ExplainerCatalog.All.ContainsKey(uid));
            Assert.NotEmpty(ExplainerCatalog.All[uid].Equations);
        }
    }

    [Fact]
    public void SubsurfaceFluidMetrics_ReflectTwoPhaseLiberationBelowPb()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;
        var res = baseInputs.Reservoir with { ReservoirPressurePsi = 3000, BubblePointPressurePsi = 2130 };
        var singlePhase = PvtEngine.Compute(res, 2500, 600, 120);
        var twoPhase = PvtEngine.Compute(res, 1100, 320, 110);

        Assert.Equal(1.0, singlePhase.SandfaceKro, 6);
        Assert.Equal(0.0, singlePhase.SandfaceGasSatPct, 6);
        Assert.InRange(twoPhase.SandfaceKro, 0.18, 0.85);
        Assert.True(twoPhase.SandfaceGasSatPct > 10.0);
        Assert.True(twoPhase.ViscosityMultiplier > singlePhase.ViscosityMultiplier);
    }

    [Fact]
    public void ChokeOpening_ShutInAndMonotonicSweep_HasNoCliffAndIgnoresStaleBean()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;

        // Shut-In (0% choke): zero flow, Pwf == Pr, Pwh <= Pr, zero slugging
        var shutSnap = SimulationCoordinator.Run(baseInputs with
        {
            Choke = baseInputs.Choke with { OpeningPct = 0.0 }
        });
        Assert.Equal(0.0, shutSnap.Nodal.OperatingOilStbd, 3);
        Assert.Equal(baseInputs.Reservoir.ReservoirPressurePsi, shutSnap.Nodal.OperatingPwfPsi, 3);
        Assert.True(shutSnap.Nodal.WellheadPressurePsi <= baseInputs.Reservoir.ReservoirPressurePsi + 1e-3);
        Assert.Equal(0.0, shutSnap.Nodal.SlugIntensity, 4);

        // Monotonic sweep across [12% .. 100%] leaving stale BeanSize64thIn = 37.6 untouched
        double[] openings = [12, 28, 48, 68, 84, 88, 95, 100];
        double prevQo = -1.0;
        double prevPwh = double.MaxValue;
        foreach (double pct in openings)
        {
            var snap = SimulationCoordinator.Run(baseInputs with
            {
                Choke = baseInputs.Choke with { OpeningPct = pct }
            });
            Assert.True(snap.Nodal.OperatingOilStbd > prevQo, $"Qo did not increase at {pct}%");
            Assert.True(snap.Nodal.WellheadPressurePsi <= prevPwh + 1e-6, $"Pwh jumped upward at {pct}%");
            prevQo = snap.Nodal.OperatingOilStbd;
            prevPwh = snap.Nodal.WellheadPressurePsi;
        }
    }

    [Fact]
    public void TargetPwfOverride_DrawdownStudy_CrossesBubblePointToAofAndSlugs()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;
        double pr = baseInputs.Reservoir.ReservoirPressurePsi;
        double pb = baseInputs.Reservoir.BubblePointPressurePsi;

        var shut = SimulationCoordinator.Run(baseInputs with { Wellbore = baseInputs.Wellbore with { TargetPwfPsiOverride = pr } });
        var atPb = SimulationCoordinator.Run(baseInputs with { Wellbore = baseInputs.Wellbore with { TargetPwfPsiOverride = pb } });
        var slugging = SimulationCoordinator.Run(baseInputs with { Wellbore = baseInputs.Wellbore with { TargetPwfPsiOverride = 1200.0 } });
        var aof = SimulationCoordinator.Run(baseInputs with { Wellbore = baseInputs.Wellbore with { TargetPwfPsiOverride = 0.0 } });

        Assert.Equal(0.0, shut.Nodal.OperatingOilStbd, 3);
        Assert.InRange(atPb.Nodal.OperatingOilStbd, atPb.Ipr.QobStbd * 0.99, atPb.Ipr.QobStbd * 1.01);
        Assert.True(slugging.Nodal.OperatingOilStbd > atPb.Nodal.OperatingOilStbd);
        Assert.True(slugging.Nodal.SlugIntensity > 0.35);
        Assert.True(slugging.Nodal.SlugFrequencyHz > 0.5);
        Assert.True(slugging.Nodal.WellboreGasVoidFraction > 0.20);
        Assert.InRange(aof.Nodal.OperatingOilStbd, aof.Ipr.QomaxStbd * 0.99, aof.Ipr.QomaxStbd * 1.01);
    }

    [Fact]
    public void Midstream_WhenWellShutIn_YieldsZeroRatesAndIdlePump()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;
        var shutSnap = SimulationCoordinator.Run(baseInputs with
        {
            Choke = baseInputs.Choke with { OpeningPct = 0.0 }
        });

        Assert.Equal(0.0, shutSnap.Midstream.SeparatorTrain.TotalGasMscfd, 4);
        Assert.Equal(0.0, shutSnap.Midstream.GasConditioning.CompressorPowerHp, 4);
        Assert.Equal(0.0, shutSnap.Midstream.StorageLactExport.ExportPumpPowerHp, 4);
        Assert.False(shutSnap.Midstream.StorageLactExport.CustodyTransferSpecMet);
    }

    [Fact]
    public void BeggsBrill_SegmentalProfile_IsMonotonicWithDepthRateAndDeviation()
    {
        var res = new ReservoirInputs
        {
            ApiGravity = 36,
            GasSpecificGravity = 0.78,
            ReservoirTempF = 185,
            BubblePointPressurePsi = 2130,
            SolutionGorScfStb = 650,
            WaterCutPct = 10
        };
        var wellVert = new WellboreInputs { TubingDepthFt = 6500, TubingIdIn = 2.441, DeviationDeg = 90, GlrScfStb = 650, VlpMethod = VlpCorrelationKind.BeggsBrill };
        var wellDev = wellVert with { DeviationDeg = 45 };

        var travLow = VlpFlowlineChokeEngine.TraverseVerticalTubing(wellVert, res, 320, 400, 2130);
        var travHigh = VlpFlowlineChokeEngine.TraverseVerticalTubing(wellVert, res, 320, 1400, 2130);
        var travDev = VlpFlowlineChokeEngine.TraverseVerticalTubing(wellDev, res, 320, 400, 2130);

        Assert.True(travVertIsMonotonic(travLow.Profile));
        Assert.True(travHigh.FricPsi > travLow.FricPsi);
        Assert.True(travLow.HydroPsi > travDev.HydroPsi);

        // Verify per-depth holdup, void fraction, and P(z) < Pb bubble tracking
        foreach (var pt in travLow.Profile)
        {
            Assert.False(string.IsNullOrWhiteSpace(pt.FlowRegime));
            Assert.InRange(pt.LiquidHoldup, 0.01, 1.0);
            Assert.InRange(pt.GasVoidFraction, 0.0, 0.99);
            if (pt.PressurePsi < 2130.0)
            {
                Assert.True(pt.BubbleSizeScale > 0.0);
                Assert.True(pt.GasVoidFraction > 0.0);
            }
        }

        // High-wellhead pressure completely above Pb with zero excess free gas -> single-phase liquid everywhere
        var travSingle = VlpFlowlineChokeEngine.TraverseVerticalTubing(wellVert, res with { WaterCutPct = 0.0 }, 2400, 600, 2130);
        Assert.All(travSingle.Profile, pt =>
        {
            Assert.Equal("1-Phase Liquid", pt.FlowRegime);
            Assert.Equal(1.0, pt.LiquidHoldup, 4);
            Assert.Equal(0.0, pt.GasVoidFraction, 4);
            Assert.Equal(0.0, pt.BubbleSizeScale, 4);
        });

        static bool travVertIsMonotonic(IReadOnlyList<DepthPressurePoint> pts)
        {
            for (int i = 1; i < pts.Count; i++)
                if (pts[i].PressurePsi < pts[i - 1].PressurePsi || pts[i].DepthFt <= pts[i - 1].DepthFt)
                    return false;
            return true;
        }
    }

    [Fact]
    public void NodalConvergence_AllNaturalFlowPresetsConvergeTightly()
    {
        foreach (var preset in PresetCatalog.All)
        {
            if (preset.Inputs.Wellbore.FixedWellheadPressurePsi.HasValue || preset.Inputs.Wellbore.TargetPwfPsiOverride.HasValue)
                continue;

            var snap = SimulationCoordinator.Run(preset.Inputs);
            double pwfIpr = IprEngine.InterpolatePwfForRate(snap.Ipr, snap.Nodal.OperatingOilStbd);
            if (snap.Nodal.OperatingOilStbd > 5.0 && snap.Nodal.OperatingOilStbd < snap.Ipr.QomaxStbd * 0.96)
            {
                Assert.InRange(Math.Abs(pwfIpr - snap.Nodal.OperatingPwfPsi), 0.0, 12.0);
            }
        }
    }

    [Fact]
    public void SachdevaChoke_CriticalSubcriticalBoundaryAndDakJt_AreContinuousAndPhysical()
    {
        var resLowGlr = new ReservoirInputs { ApiGravity = 36, GasSpecificGravity = 0.78, BubblePointPressurePsi = 2130, SolutionGorScfStb = 650, WaterCutPct = 5 };
        var choke = new ChokeInputs { OpeningPct = 36, DischargeCoeff = 0.85 };

        var critLow = VlpFlowlineChokeEngine.ComputeChokeUpstreamPressure(60, 600, 700, choke, resLowGlr, 120);
        var critHigh = VlpFlowlineChokeEngine.ComputeChokeUpstreamPressure(120, 600, 700, choke, resLowGlr, 120);
        Assert.True(critLow.IsCritical);
        Assert.True(critHigh.IsCritical);
        // Critical flow isolates upstream Pwh from downstream pressure fluctuations
        Assert.InRange(Math.Abs(critLow.PwhPsia - critHigh.PwhPsia), 0.0, 1.0);

        // High downstream backpressure transitions smoothly to subcritical without a step jump
        double pSubIn = critLow.PwhPsia * 0.80;
        var sub = VlpFlowlineChokeEngine.ComputeChokeUpstreamPressure(pSubIn, 600, 700, choke, resLowGlr, 120);
        Assert.False(sub.IsCritical);
        Assert.True(sub.PwhPsia > pSubIn);
        Assert.True(sub.PwhPsia < critLow.PwhPsia * 1.45);

        // Higher GLR increases real-gas DAK Joule-Thomson cooling
        var gassy = VlpFlowlineChokeEngine.ComputeChokeUpstreamPressure(80, 600, 2600, choke, resLowGlr, 120);
        Assert.True(gassy.JtCoolF > critLow.JtCoolF);
    }

    [Fact]
    public void Midstream_StokesSettlingAndGasReconciliation_CouplePhysically()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;

        // Dry oil (0% WC) -> zero water carryover into treater
        var drySnap = SimulationCoordinator.Run(baseInputs with
        {
            Reservoir = baseInputs.Reservoir with { WaterCutPct = 0.0 }
        });
        Assert.Equal(0.0, drySnap.Midstream.TreaterDesalter.InletBswPct, 4);
        Assert.Equal(0.0, drySnap.Midstream.TreaterDesalter.OutletBswPct, 4);

        // Cooler treater lowers Stokes settling velocity and increases outlet BS&W
        var hotSnap = SimulationCoordinator.Run(baseInputs with
        {
            Reservoir = baseInputs.Reservoir with { WaterCutPct = 35.0 },
            Midstream = baseInputs.Midstream with { TreaterTempF = 185.0 }
        });
        var coolSnap = SimulationCoordinator.Run(baseInputs with
        {
            Reservoir = baseInputs.Reservoir with { WaterCutPct = 35.0 },
            Midstream = baseInputs.Midstream with { TreaterTempF = 95.0 }
        });
        Assert.True(hotSnap.Midstream.TreaterDesalter.StokesSettlingVelocityFps > coolSnap.Midstream.TreaterDesalter.StokesSettlingVelocityFps);
        Assert.True(coolSnap.Midstream.TreaterDesalter.OutletBswPct > hotSnap.Midstream.TreaterDesalter.OutletBswPct);

        // Excess free wellhead GLR routes to HP Stage 1 without inflating LP/Stock Tank flash gas
        var gassySnap = SimulationCoordinator.Run(baseInputs with
        {
            Wellbore = baseInputs.Wellbore with { GlrScfStb = 1800 }
        });
        var sep = gassySnap.Midstream.SeparatorTrain;
        double sumStageGas = sep.Stages.Sum(s => s.GasRateMscfd);
        Assert.Equal(gassySnap.Nodal.OperatingGasMscfd, sep.TotalGasMscfd, 2);
        Assert.Equal(sep.TotalGasMscfd, sumStageGas, 2);
        Assert.True(sep.Stages[0].GasRateMscfd > sep.Stages[1].GasRateMscfd + sep.Stages[2].GasRateMscfd);
    }

    [Fact]
    public void Midstream_MultiStageRecompression_ReducesPowerVsFullLpCompression()
    {
        var baseInputs = PresetCatalog.All.First(p => p.Id == "kirkuk-reference").Inputs;
        var snap = SimulationCoordinator.Run(baseInputs);
        var gc = snap.Midstream.GasConditioning;

        double stageSum = gc.LpToMpPowerHp + gc.MpToHpPowerHp + gc.HpToSalesPowerHp;
        Assert.Equal(gc.CompressorPowerHp, stageSum, 3);
        Assert.True(gc.HpSuctionPressurePsia > gc.SuctionPressurePsia);

        // Compare against naive 100% gas compression starting at LP separator pressure (35 psia)
        double pSuc = gc.SuctionPressurePsia;
        double pDis = gc.DischargePressurePsia;
        double ratio = pDis / pSuc;
        int n = 3;
        double zAvg = PvtEngine.DranchukAbuKassemZ(Math.Sqrt(pSuc * pDis), 120.0, baseInputs.Reservoir.GasSpecificGravity);
        double naiveHp = (gc.InletGasMscfd / 1000.0) * 22.0 * n * zAvg
            * ((1.28 / 0.28) * (Math.Pow(ratio, 0.28 / (1.28 * n)) - 1.0)) / 0.80;

        Assert.True(gc.CompressorPowerHp < naiveHp * 0.70, $"Expected multi-stage HP ({gc.CompressorPowerHp:F1}) < 70% of naive LP-suction HP ({naiveHp:F1})");
    }
}
