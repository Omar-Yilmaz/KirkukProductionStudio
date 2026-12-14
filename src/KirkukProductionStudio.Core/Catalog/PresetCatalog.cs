using KirkukProductionStudio.Core.Models;
using KirkukProductionStudio.Core.Physics;

namespace KirkukProductionStudio.Core.Catalog;

public static class PresetCatalog
{
    public static IReadOnlyList<PresetDefinition> All { get; } = BuildCatalog();

    private static IReadOnlyList<PresetDefinition> BuildCatalog()
    {
        var tarekComp = MidstreamEngine.CreateDefaultTarek15_6Crude();
        var ideal15_1 = MidstreamEngine.CreateIdealExample15_1Feed();

        return new List<PresetDefinition>
        {
            new(
                "kirkuk-reference",
                "Kirkuk Studio Flagship",
                "PE7 + PE10 + Tarek Ch.15",
                "Kirkuk Baba Dome Integrated Field Twin",
                "Undersaturated limestone producer (Pr = 3000 psi, Pb = 2130 psi) tied to 3-Stage Midstream Train & Export Pipeline",
                "Operating Qo ≈ 449 STB/d @ 56% Choke -> 3-Stage Flash (43.8° API) -> Export Pipeline",
                new SimulationInputs
                {
                    ActivePresetId = "kirkuk-reference",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        ReservoirPressurePsi = 3000,
                        BubblePointPressurePsi = 2130,
                        ProductivityIndex = 0.65,
                        WaterCutPct = 10,
                        FutureReservoirPressurePsi = 2400,
                        ReservoirTempF = 185,
                        ApiGravity = 36.0,
                        GasSpecificGravity = 0.78,
                        SolutionGorScfStb = 650
                    },
                    Wellbore = new WellboreInputs
                    {
                        TubingDepthFt = 6500,
                        TubingOdIn = 2.875,
                        TubingIdIn = 2.441,
                        GlrScfStb = 650,
                        VlpMethod = VlpCorrelationKind.BeggsBrill
                    },
                    Choke = new ChokeInputs { OpeningPct = 56, BeanSize64thIn = 37.6 },
                    Midstream = new MidstreamInputs
                    {
                        FlowlineLengthFt = 2200,
                        FlowlineIdIn = 3.0,
                        HpSeparatorPsia = 400,
                        MpSeparatorPsia = 120,
                        LpSeparatorPsia = 35,
                        Composition = tarekComp
                    }
                },
                UnitId.WellheadChoke),

            // PE2-PE8 System & Diagnostics
            new(
                "pe7-nodal",
                "PE2–PE8 Fundamentals",
                "PE7 Table 1 & Fig. 1b",
                "PE7: Subsurface-to-Surface Nodal Decomposition",
                "Full ΔP1..ΔP9 pressure loss allocation across reservoir, skin, tubing, choke, and flowline",
                "ΔP7 (Inflow) + ΔP8 (Vertical Lift) + ΔP9 (Choke + Flowline)",
                new SimulationInputs
                {
                    ActivePresetId = "pe7-nodal",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        UseDarcyProperties = true,
                        ReservoirPressurePsi = 3400,
                        BubblePointPressurePsi = 2250,
                        PermeabilityMd = 85,
                        NetPayFt = 32,
                        DrainageRadiusFt = 745,
                        WellboreRadiusFt = 0.328,
                        SkinFactor = 3.5,
                        WaterCutPct = 8,
                        ReservoirTempF = 190,
                        ApiGravity = 35.0,
                        GasSpecificGravity = 0.76,
                        SolutionGorScfStb = 620
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 7200, TubingIdIn = 2.441, GlrScfStb = 620, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 44, BeanSize64thIn = 30.4 },
                    Midstream = new MidstreamInputs { FlowlineLengthFt = 2000, FlowlineIdIn = 3.0, HpSeparatorPsia = 250, Composition = tarekComp }
                },
                UnitId.Reservoir),

            new(
                "pe8-stimulation",
                "PE2–PE8 Fundamentals",
                "PE8 Ex.1 & Ex.2",
                "PE8: Skin Damage vs. Mechanical Backpressure Diagnosis",
                "Toggle Skin s (+6 damaged vs -2 acidized) & Choke to separate reservoir vs surface bottleneck",
                "Negative skin shifts IPR curve upward; choke change moves along fixed IPR",
                new SimulationInputs
                {
                    ActivePresetId = "pe8-stimulation",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        UseDarcyProperties = true,
                        ReservoirPressurePsi = 3100,
                        BubblePointPressurePsi = 1950,
                        PermeabilityMd = 72,
                        NetPayFt = 28,
                        DrainageRadiusFt = 660,
                        WellboreRadiusFt = 0.30,
                        SkinFactor = 6.0,
                        WaterCutPct = 5,
                        ReservoirTempF = 175,
                        ApiGravity = 38.0,
                        GasSpecificGravity = 0.74,
                        SolutionGorScfStb = 580
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 6200, TubingIdIn = 2.441, GlrScfStb = 580, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 62, BeanSize64thIn = 41.2 },
                    Midstream = new MidstreamInputs { FlowlineLengthFt = 1800, FlowlineIdIn = 3.0, HpSeparatorPsia = 180, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE9 CW1 Q1 & Q2
            new(
                "pe9-cw1-q1",
                "Kirkuk Classworks (CW1–CW9)",
                "PE9 Classwork No.1 Q1",
                "CW1 Q1: Saturated Vogel IPR (Pr = 2300 psi)",
                "Solution-gas drive reservoir, test Qo = 1250 STB/d @ Pwf = 1100 psi; evaluate Pwf = 750 psi",
                "Qomax = 1733.0 STB/d | Qo(@750 psi) = 1472.5 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe9-cw1-q1",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelSaturated,
                        ReservoirPressurePsi = 2300,
                        BubblePointPressurePsi = 2300,
                        TestRateStbd = 1250,
                        TestPwfPsi = 1100,
                        WaterCutPct = 0,
                        FutureReservoirPressurePsi = 1800,
                        ApiGravity = 37,
                        GasSpecificGravity = 0.78,
                        SolutionGorScfStb = 640
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 5000, TubingIdIn = 2.992, GlrScfStb = 640, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 76, BeanSize64thIn = 49.6 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 150, Composition = tarekComp }
                },
                UnitId.Reservoir),

            new(
                "pe9-cw1-q2",
                "Kirkuk Classworks (CW1–CW9)",
                "PE9 Classwork No.1 Q2",
                "CW1 Q2: Saturated Vogel vs Constant J (Pr = Pb = 2745 psi)",
                "Test q1 = 1167 STB/d @ Pwf1 = 1923 psi; predict q2 @ Pwf2 = 1593 psi",
                "Qomax = 2324.4 STB/d | q2(@1593 psi) = 1428.8 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe9-cw1-q2",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelSaturated,
                        ReservoirPressurePsi = 2745,
                        BubblePointPressurePsi = 2745,
                        TestRateStbd = 1167,
                        TestPwfPsi = 1923,
                        WaterCutPct = 0,
                        FutureReservoirPressurePsi = 2100
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 5400, TubingIdIn = 2.992, GlrScfStb = 650, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 72, BeanSize64thIn = 47.2 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 160, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE10 CW2
            new(
                "pe10-cw2",
                "Kirkuk Classworks (CW1–CW9)",
                "PE10 Classwork No.2",
                "CW2: Undersaturated Vogel (Test Pwf > Pb)",
                "Pr = 3000 psi, Pb = 2130 psi, test Qo = 250 STB/d @ Pwf = 2500 psi (> Pb)",
                "J = 0.50 STB/d/psi | Qob = 435 STB/d | Qomax = 1026.7 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe10-cw2",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        ReservoirPressurePsi = 3000,
                        BubblePointPressurePsi = 2130,
                        TestRateStbd = 250,
                        TestPwfPsi = 2500,
                        WaterCutPct = 0,
                        FutureReservoirPressurePsi = 2300
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 6000, TubingIdIn = 2.441, GlrScfStb = 600, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 58, BeanSize64thIn = 38.8 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 220, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE11 CW3 Q1 & Q2
            new(
                "pe11-cw3-q1",
                "Kirkuk Classworks (CW1–CW9)",
                "PE11 Classwork No.3 Q1",
                "CW3 Q1: Undersaturated Vogel (Test Pwf < Pb)",
                "Pr = 3000 psia, Pb = 2130 psia, test Qo = 630.7 STB/d @ Pwf = 1700 psia (< Pb)",
                "J = 0.50 STB/d/psi | Qob = 435 STB/d | Qomax = 1026.7 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe11-cw3-q1",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        ReservoirPressurePsi = 3000,
                        BubblePointPressurePsi = 2130,
                        TestRateStbd = 630.7,
                        TestPwfPsi = 1700,
                        WaterCutPct = 0,
                        FutureReservoirPressurePsi = 2130
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 6000, TubingIdIn = 2.441, GlrScfStb = 600, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 62, BeanSize64thIn = 41.2 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 200, Composition = tarekComp }
                },
                UnitId.Reservoir),

            new(
                "pe11-cw3-q2",
                "Kirkuk Classworks (CW1–CW9)",
                "PE11 Classwork No.3 Q2",
                "CW3 Q2: Saturated Solution-Gas Drive (Pr = Pb = 2500 psia)",
                "Stabilized test Qo = 350 STB/d @ Pwf = 2000 psia",
                "Qomax = 1215.3 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe11-cw3-q2",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelSaturated,
                        ReservoirPressurePsi = 2500,
                        BubblePointPressurePsi = 2500,
                        TestRateStbd = 350,
                        TestPwfPsi = 2000,
                        WaterCutPct = 0,
                        FutureReservoirPressurePsi = 2000
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 5500, TubingIdIn = 2.441, GlrScfStb = 580, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 64, BeanSize64thIn = 42.4 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 180, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE12 CW4 Standing Future & FE
            new(
                "pe12-cw4-standing",
                "Kirkuk Classworks (CW1–CW9)",
                "PE12 Classwork No.4",
                "CW4: Standing Future IPR & Flow Efficiency",
                "Pr = 4000 → 3000 psi, Qo = 600 @ 3200 psi, kro: 1.0 → 0.66, μo: 2.4 → 2.2 cp, Bo: 1.2 → 1.15",
                "Qomaxp = 1829 STB/d | Jp* = 0.823 | Jf* = 0.618 | Qomaxf = 1030 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe12-cw4-standing",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.StandingFlowEfficiency,
                        ReservoirPressurePsi = 4000,
                        BubblePointPressurePsi = 4000,
                        TestRateStbd = 600,
                        TestPwfPsi = 3200,
                        FlowEfficiency = 1.0,
                        FutureReservoirPressurePsi = 3000,
                        PresentKro = 1.0,
                        PresentMuo = 2.4,
                        PresentBo = 1.2,
                        FutureKro = 0.66,
                        FutureMuo = 2.2,
                        FutureBo = 1.15,
                        WaterCutPct = 0
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 7800, TubingIdIn = 2.441, GlrScfStb = 700, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 55, BeanSize64thIn = 37.0 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 350, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE13 CW5 Wiggins
            new(
                "pe13-cw5-wiggins",
                "Kirkuk Classworks (CW1–CW9)",
                "PE13 Classwork No.5",
                "CW5: Wiggins Present & Future IPR (2500 → 2200 psia)",
                "Saturated well producing 350 STB/d @ 2000 psia; forecast decline to 2200 psia",
                "Qomaxp = 1264 STB/d | Qomaxf = 989 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe13-cw5-wiggins",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.WigginsThreePhase,
                        ReservoirPressurePsi = 2500,
                        BubblePointPressurePsi = 2500,
                        TestRateStbd = 350,
                        TestPwfPsi = 2000,
                        FutureReservoirPressurePsi = 2200,
                        WaterCutPct = 20
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 5500, TubingIdIn = 2.441, GlrScfStb = 520, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 66, BeanSize64thIn = 43.6 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 160, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE14 Ex.1 Darcy
            new(
                "pe14-ex1-darcy",
                "Kirkuk Classworks (CW1–CW9)",
                "PE14 Example 1",
                "PE14 Ex.1: Darcy PSS Reservoir J vs. Flow Test J",
                "k = 65 md, h = 20 ft, re = 666 ft, rw = 0.3 ft, s = -0.5, μo = 2.4 cp, Bo = 1.4, Pr = 3000 psi",
                "Analytical Darcy J ≈ 0.42 STB/d/psi vs Test J = 0.35 STB/d/psi",
                new SimulationInputs
                {
                    ActivePresetId = "pe14-ex1-darcy",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        UseDarcyProperties = true,
                        ReservoirPressurePsi = 3000,
                        BubblePointPressurePsi = 1500,
                        PermeabilityMd = 65,
                        NetPayFt = 20,
                        DrainageRadiusFt = 666,
                        WellboreRadiusFt = 0.30,
                        SkinFactor = -0.5,
                        ReservoirTempF = 150,
                        ApiGravity = 34.0,
                        GasSpecificGravity = 0.72,
                        SolutionGorScfStb = 450,
                        WaterCutPct = 0
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 6200, TubingIdIn = 2.441, GlrScfStb = 450, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 52, BeanSize64thIn = 35.2 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 180, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE15 CW8 Fetkovich 4-Point
            new(
                "pe15-cw8-fetkovich",
                "Kirkuk Classworks (CW1–CW9)",
                "PE15 Classwork No.8 (Beggs)",
                "CW6/CW8: Fetkovich 4-Point Flow-After-Flow & Future IPR",
                "Pr = 3600 psi; 4-rate tests (263@3170, 383@2890, 497@2440, 640@2150) -> Future Pr = 2000 psi",
                "n ≈ 0.85, C ≈ 0.00079 | AOF ≈ 937 STB/d | Future AOF ≈ 191 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "pe15-cw8-fetkovich",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.FetkovichPowerLaw,
                        ReservoirPressurePsi = 3600,
                        BubblePointPressurePsi = 3600,
                        FutureReservoirPressurePsi = 2000,
                        FetkovichN = 0.854,
                        FetkovichC = 0.00079,
                        WaterCutPct = 0,
                        MultiRateTests = new[]
                        {
                            new FlowTestPoint(263, 3170),
                            new FlowTestPoint(383, 2890),
                            new FlowTestPoint(497, 2440),
                            new FlowTestPoint(640, 2150)
                        }
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 7400, TubingIdIn = 2.441, GlrScfStb = 650, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 58, BeanSize64thIn = 38.8 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 240, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE16 Klins-Clark
            new(
                "pe16-klins-clark",
                "Kirkuk Classworks (CW1–CW9)",
                "PE16 Lecture",
                "PE16: Klins-Clark Variable Exponent & Case 3",
                "Solution-gas drive exponent d = [0.28 + 0.72(Pr/Pb)]*(1.24 + 0.001 Pb) for improved curvature",
                "Captures sharper depletion curvature than fixed-0.8 Vogel",
                new SimulationInputs
                {
                    ActivePresetId = "pe16-klins-clark",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.KlinsClark,
                        ReservoirPressurePsi = 2600,
                        BubblePointPressurePsi = 3000,
                        TestRateStbd = 520,
                        TestPwfPsi = 1900,
                        FutureReservoirPressurePsi = 1900,
                        WaterCutPct = 0
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 6000, TubingIdIn = 2.441, GlrScfStb = 620, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 60, BeanSize64thIn = 40.0 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 200, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE17 CW7 Commingled Zones
            new(
                "pe17-cw7-commingled",
                "Kirkuk Classworks (CW1–CW9)",
                "PE17 Classwork No.7",
                "CW7: Commingled Oil-Water Zones & Shut-In Crossflow",
                "4 multi-rate water-cut tests: (47@1300,85%), (90@920,60%), (125@630,48%), (162@310,45%)",
                "Pso ≈ 1373 psig, Jo ≈ 0.0845 | Psw ≈ 2528 psig, Jw ≈ 0.0326 | Crossflow ≈ 27 bbl/d @ 1695 psig",
                new SimulationInputs
                {
                    ActivePresetId = "pe17-cw7-commingled",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.CommingledZonal,
                        ReservoirPressurePsi = 2528,
                        BubblePointPressurePsi = 1200,
                        WaterCutPct = 52,
                        MultiRateTests = new[]
                        {
                            new FlowTestPoint(47,  1300, 85),
                            new FlowTestPoint(90,  920,  60),
                            new FlowTestPoint(125, 630,  48),
                            new FlowTestPoint(162, 310,  45)
                        }
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 4200, TubingIdIn = 1.995, GlrScfStb = 350, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 68, BeanSize64thIn = 44.8 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 90, Composition = tarekComp }
                },
                UnitId.Reservoir),

            // PE18-PE19 CW8 VLP Q1 & Q2
            new(
                "pe19-cw8-q1",
                "VLP & Flowlines (PE18–PE20)",
                "PE19 Classwork No.8 Q1",
                "CW8 Q1: Gilbert Vertical Tubing Traverse (13,000 ft)",
                "2-3/8\" OD (1.995\" ID), qL = 100 bbl/d, GLR = 1000 scf/bbl, THP = 200 psi -> solve Pwf",
                "Equivalent depth H2 = 15,600 ft | Pwf ≈ 1,900 psi",
                new SimulationInputs
                {
                    ActivePresetId = "pe19-cw8-q1",
                    Reservoir = new ReservoirInputs { Model = IprModelKind.VogelSaturated, ReservoirPressurePsi = 2800, BubblePointPressurePsi = 2500, ProductivityIndex = 0.45, WaterCutPct = 0 },
                    Wellbore = new WellboreInputs
                    {
                        TubingDepthFt = 13000,
                        TubingOdIn = 2.375,
                        TubingIdIn = 1.995,
                        GlrScfStb = 1000,
                        VlpMethod = VlpCorrelationKind.GilbertChart,
                        FixedWellheadPressurePsi = 200
                    },
                    Choke = new ChokeInputs { OpeningPct = 82, BeanSize64thIn = 53.2 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 120, Composition = tarekComp }
                },
                UnitId.Wellbore),

            new(
                "pe19-cw8-q2",
                "VLP & Flowlines (PE18–PE20)",
                "PE19 Classwork No.8 Q2",
                "CW8 Q2: Gilbert Vertical Tubing Traverse (8,000 ft, Solve THP)",
                "2-3/8\" OD (1.995\" ID), qL = 600 bbl/d, GLR = 400 scf/bbl, Pwf = 2200 psi -> solve THP",
                "Equivalent depth H1 = 4,000 ft | THP ≈ 530 psi",
                new SimulationInputs
                {
                    ActivePresetId = "pe19-cw8-q2",
                    Reservoir = new ReservoirInputs { Model = IprModelKind.VogelSaturated, ReservoirPressurePsi = 3100, BubblePointPressurePsi = 2400, ProductivityIndex = 0.90, WaterCutPct = 0 },
                    Wellbore = new WellboreInputs
                    {
                        TubingDepthFt = 8000,
                        TubingOdIn = 2.375,
                        TubingIdIn = 1.995,
                        GlrScfStb = 400,
                        VlpMethod = VlpCorrelationKind.GilbertChart
                    },
                    Choke = new ChokeInputs { OpeningPct = 46, BeanSize64thIn = 31.6 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 120, Composition = tarekComp }
                },
                UnitId.Wellbore),

            // PE20 CW9 Horizontal Flowline
            new(
                "pe20-cw9-q1",
                "VLP & Flowlines (PE18–PE20)",
                "PE20 Classwork No.9 Q1 & Q2",
                "CW9: Horizontal Flowline & API RP 14E Velocity Check",
                "1000 BPD, Psep = 100 psig, Lf = 2500 ft, df = 3 in, GLR = 1000 scf/bbl (test 4\" @ 5000 GLR too)",
                "Pth ≈ 150 psig (3\"/1000 GLR) | Pth ≈ 190 psig (4\"/5000 GLR)",
                new SimulationInputs
                {
                    ActivePresetId = "pe20-cw9-q1",
                    Reservoir = new ReservoirInputs { Model = IprModelKind.VogelUndersaturated, ReservoirPressurePsi = 3300, BubblePointPressurePsi = 2100, ProductivityIndex = 0.85, WaterCutPct = 0 },
                    Wellbore = new WellboreInputs { TubingDepthFt = 6000, TubingIdIn = 2.992, GlrScfStb = 1000, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 92, BeanSize64thIn = 59.2 },
                    Midstream = new MidstreamInputs { FlowlineLengthFt = 2500, FlowlineIdIn = 3.0, HpSeparatorPsia = 100, Composition = tarekComp }
                },
                UnitId.FlowlineManifold),

            // Tarek Ahmed 3E Worked Examples
            new(
                "tarek-ex7-11",
                "Tarek Ahmed 3E Examples",
                "Tarek Ahmed 3E Ex. 7-11",
                "Ex. 7-11: Muskat-Evinger Case 3 (Pr > Pb, Pwf < Pb)",
                "Pr = 4000 psi, Pb = 3200 psi, test Qo = 280 STB/d @ Pwf = 3600 psi",
                "J = 0.70 STB/d/psi | Qob = 560 STB/d | Qomax = 1680 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "tarek-ex7-11",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.MuskatEvingerCase3,
                        ReservoirPressurePsi = 4000,
                        BubblePointPressurePsi = 3200,
                        TestRateStbd = 280,
                        TestPwfPsi = 3600,
                        WaterCutPct = 0
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 7500, TubingIdIn = 2.992, GlrScfStb = 750, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 62, BeanSize64thIn = 41.2 },
                    Midstream = new MidstreamInputs { HpSeparatorPsia = 280, Composition = tarekComp }
                },
                UnitId.Reservoir),

            new(
                "tarek-ex7-12",
                "Tarek Ahmed 3E Examples",
                "Tarek Ahmed 3E Ex. 7-12",
                "Ex. 7-12: Horizontal Well (Joshi / Borisov / Giger-Reiss)",
                "L = 2000 ft horizontal drainhole, 120 acres, k = 100 md, h = 60 ft, Bo = 1.2, μo = 0.9 cp, Δp = 500 psi",
                "Borisov: 18,700 | Joshi: 20,154 | Renard-Dupuy: 20,885 | Giger-Reiss: 22,286 STB/d",
                new SimulationInputs
                {
                    ActivePresetId = "tarek-ex7-12",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.HorizontalWell,
                        HorizontalMethod = HorizontalCorrelationKind.Joshi,
                        ReservoirPressurePsi = 3000,
                        BubblePointPressurePsi = 1800,
                        HorizontalLengthFt = 2000,
                        DrainageAreaAcres = 120,
                        PermeabilityMd = 100,
                        VerticalPermeabilityMd = 100,
                        NetPayFt = 60,
                        WellboreRadiusFt = 0.30,
                        TestPwfPsi = 2500,
                        ReservoirTempF = 180,
                        ApiGravity = 38.0,
                        GasSpecificGravity = 0.72,
                        SolutionGorScfStb = 500,
                        WaterCutPct = 5
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 5800, TubingOdIn = 4.5, TubingIdIn = 3.958, GlrScfStb = 500, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 88, BeanSize64thIn = 56.8 },
                    Midstream = new MidstreamInputs { FlowlineLengthFt = 1600, FlowlineIdIn = 6.0, HpSeparatorPsia = 220, Composition = tarekComp }
                },
                UnitId.Reservoir),

            new(
                "tarek-ex15-6",
                "Tarek Ahmed 3E Examples",
                "Tarek Ahmed 3E Ex. 15-6",
                "Ex. 15-6: 3-Stage Separator Flash & Optimum Psep",
                "11-component crude (Pb = 1708.7 psia @ 131°F) flashed at 400 psia -> 350 psia -> Stock Tank (14.7 psia)",
                "nL,st ≈ 0.486 | Stock-Tank API ≈ 41.9° | Rs ≈ 573 scf/STB | Bo ≈ 1.325 bbl/STB",
                new SimulationInputs
                {
                    ActivePresetId = "tarek-ex15-6",
                    Reservoir = new ReservoirInputs
                    {
                        Model = IprModelKind.VogelUndersaturated,
                        ReservoirPressurePsi = 2600,
                        BubblePointPressurePsi = 1708.7,
                        ProductivityIndex = 0.90,
                        ReservoirTempF = 131,
                        ApiGravity = 41.9,
                        GasSpecificGravity = 0.78,
                        SolutionGorScfStb = 573,
                        WaterCutPct = 4
                    },
                    Wellbore = new WellboreInputs { TubingDepthFt = 5500, TubingIdIn = 2.441, GlrScfStb = 573, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 66, BeanSize64thIn = 43.6 },
                    Midstream = new MidstreamInputs
                    {
                        FlowlineLengthFt = 1800,
                        FlowlineIdIn = 3.0,
                        HpSeparatorPsia = 400,
                        HpSeparatorTempF = 72,
                        MpSeparatorPsia = 350,
                        MpSeparatorTempF = 72,
                        LpSeparatorPsia = 80,
                        LpSeparatorTempF = 68,
                        StockTankPsia = 14.7,
                        StockTankTempF = 60,
                        C7PlusMw = 252.0,
                        C7PlusSg = 0.8429,
                        Composition = tarekComp
                    }
                },
                UnitId.SeparatorTrain),

            new(
                "tarek-ex15-1",
                "Tarek Ahmed 3E Examples",
                "Tarek Ahmed 3E Ex. 15-1",
                "Ex. 15-1: Ideal 6-Component Rachford-Rice Flash (50 psia, 100°F)",
                "C3–C6 hydrocarbon feed flashed at 50 psia & 100°F via Newton-Raphson",
                "nv = 0.10864 | nL = 0.89136",
                new SimulationInputs
                {
                    ActivePresetId = "tarek-ex15-1",
                    Reservoir = new ReservoirInputs { Model = IprModelKind.VogelUndersaturated, ReservoirPressurePsi = 2200, BubblePointPressurePsi = 1400, ProductivityIndex = 0.65, WaterCutPct = 0 },
                    Wellbore = new WellboreInputs { TubingDepthFt = 4500, TubingIdIn = 2.441, GlrScfStb = 450, VlpMethod = VlpCorrelationKind.BeggsBrill },
                    Choke = new ChokeInputs { OpeningPct = 70, BeanSize64thIn = 46.0 },
                    Midstream = new MidstreamInputs
                    {
                        HpSeparatorPsia = 50,
                        HpSeparatorTempF = 100,
                        MpSeparatorPsia = 30,
                        MpSeparatorTempF = 85,
                        LpSeparatorPsia = 18,
                        LpSeparatorTempF = 72,
                        UseIdealKValues = true,
                        Composition = ideal15_1
                    }
                },
                UnitId.SeparatorTrain)
        };
    }
}
