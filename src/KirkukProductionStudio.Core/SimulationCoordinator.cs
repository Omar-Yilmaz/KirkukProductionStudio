using KirkukProductionStudio.Core.Models;
using KirkukProductionStudio.Core.Physics;

namespace KirkukProductionStudio.Core;

public static class SimulationCoordinator
{
    public static SimulationSnapshot Run(SimulationInputs inputs)
    {
        var comps = inputs.Midstream.Composition.Count > 0
            ? inputs.Midstream.Composition
            : MidstreamEngine.CreateDefaultTarek15_6Crude();

        var normalizedInputs = inputs with
        {
            Midstream = inputs.Midstream with { Composition = comps }
        };

        // Pass 1: Initial PVT at estimated flowing pressure to build IPR
        double estPwf = Math.Max(14.7, Math.Min(normalizedInputs.Reservoir.ReservoirPressurePsi * 0.65,
            normalizedInputs.Reservoir.BubblePointPressurePsi * 0.85));
        var pvtPre = PvtEngine.Compute(normalizedInputs.Reservoir, estPwf, normalizedInputs.Midstream.HpSeparatorPsia, 100.0);
        var ipr = IprEngine.Compute(normalizedInputs.Reservoir, pvtPre);

        // Pass 2: Couple VLP, Choke, Flowline & Nodal point
        var (vlp, nodal, flowline) = VlpFlowlineChokeEngine.SolveNodalAndVlp(normalizedInputs, pvtPre, ipr);

        // Pass 3: Recompute exact PVT at true operating Pwf and Wellhead P/T
        var pvtFinal = PvtEngine.Compute(normalizedInputs.Reservoir, nodal.OperatingPwfPsi, nodal.WellheadPressurePsi, nodal.WellheadTempF);

        // Pass 4: Midstream train driven live by nodal operating rates & separator conditions
        var midstream = MidstreamEngine.ComputeAll(normalizedInputs, nodal, flowline);

        var alarms = EvaluateAlarms(normalizedInputs, pvtFinal, nodal, midstream);

        return new SimulationSnapshot(normalizedInputs, pvtFinal, ipr, vlp, nodal, midstream, alarms);
    }

    private static IReadOnlyList<PlantAlarm> EvaluateAlarms(
        SimulationInputs inputs,
        PvtResult pvt,
        NodalResult nodal,
        MidstreamResult mid)
    {
        var list = new List<PlantAlarm>();

        if (nodal.OperatingOilStbd <= 0.5)
        {
            list.Add(new PlantAlarm(
                "CHOKE_SHUT",
                UnitId.WellheadChoke,
                "warn",
                "Well Shut In — Zero Surface Throughput (Static Tubing Column)",
                "البئر مغلق — الإنتاج السطحي صفري (عمود سائل ساكن)"));
        }
        else if (nodal.OperatingPwfPsi < pvt.ActivePbPsi)
        {
            list.Add(new PlantAlarm(
                "PB_NUCLEATION",
                UnitId.Reservoir,
                nodal.SlugIntensity >= 0.45 ? "warn" : "info",
                $"Two-Phase Sandface ({nodal.WellboreFlowRegime}): Pwf ({nodal.OperatingPwfPsi:F0}) < Pb ({pvt.ActivePbPsi:F0} psi), Slug {nodal.SlugFrequencyHz:F2} Hz",
                $"تدفق ثنائي الطور ({nodal.WellboreFlowRegime}): ضغط القاع أقل من ضغط الفقاعة ({pvt.ActivePbPsi:F0} psi)"));
        }

        if (nodal.WellheadTempF < 55.0)
        {
            list.Add(new PlantAlarm(
                "JT_HYDRATE",
                UnitId.WellheadChoke,
                "warn",
                $"Joule-Thomson Cooling Alert: Wellhead T = {nodal.WellheadTempF:F1} °F (Hydrate/Wax Risk)",
                $"تحذير تبريد جول-طومسون: حرارة رأس البئر {nodal.WellheadTempF:F1} °F (خطر الهيدرات/الشمع)"));
        }

        if (mid.Flowline.ErosionalWarning)
        {
            list.Add(new PlantAlarm(
                "API14E_EROSION",
                UnitId.FlowlineManifold,
                "danger",
                $"API RP 14E Erosional Velocity Exceeded ({mid.Flowline.MixtureVelocityFps:F1} > {mid.Flowline.ErosionalVelocityFps:F1} ft/s)",
                $"تجاوز سرعة التآكل المعيارية API RP 14E ({mid.Flowline.MixtureVelocityFps:F1} > {mid.Flowline.ErosionalVelocityFps:F1} ft/s)"));
        }

        if (!mid.TreaterDesalter.SpecMet)
        {
            list.Add(new PlantAlarm(
                "EXPORT_BSW_SALT",
                UnitId.TreaterDesalter,
                "warn",
                $"Crude Export Off-Spec: BS&W {mid.TreaterDesalter.OutletBswPct:F2}% / Salt {mid.TreaterDesalter.SaltOutPtb:F1} PTB",
                $"النفط الخام خارج المواصفة: نسبة الماء والرواسب {mid.TreaterDesalter.OutletBswPct:F2}% / الملوحة {mid.TreaterDesalter.SaltOutPtb:F1} PTB"));
        }

        if (!mid.ProducedWater.ReinjectionSpecMet)
        {
            list.Add(new PlantAlarm(
                "WATER_OIL_SPEC",
                UnitId.ProducedWater,
                "warn",
                $"Produced Water Oil Content {mid.ProducedWater.OilInWaterOutPpm:F1} mg/L > 29 mg/L Limit",
                $"محتوى النفط في الماء المنتج {mid.ProducedWater.OilInWaterOutPpm:F1} mg/L أعلى من الحد المسموح 29 mg/L"));
        }

        if (!mid.GasConditioning.PipelineGasSpecMet)
        {
            list.Add(new PlantAlarm(
                "GAS_DEWPOINT",
                UnitId.GasConditioning,
                "warn",
                $"Sales Gas Moisture {mid.GasConditioning.TegWaterOutLbMmscf:F1} lb/MMscf > 7.0 Pipeline Spec",
                $"رطوبة الغاز {mid.GasConditioning.TegWaterOutLbMmscf:F1} lb/MMscf أعلى من حد خط الأنابيب 7.0"));
        }

        return list;
    }
}
