using KirkukProductionStudio.Core.Models;

namespace KirkukProductionStudio.Core.Physics;

public static class MidstreamEngine
{
    public static IReadOnlyList<CompositionComponent> CreateDefaultTarek15_6Crude() => new List<CompositionComponent>
    {
        new("CO2", "Carbon Dioxide", 0.0008, 44.01, 547.9, 1071.0, 0.2250, 51.00, 652.0, 194.0),
        new("N2",  "Nitrogen",       0.0164, 28.01, 227.6,  493.0, 0.0400, 50.40, 470.0, 109.0),
        new("C1",  "Methane",        0.2840, 16.04, 343.37, 667.8, 0.0104, 18.70, 300.0,  94.0),
        new("C2",  "Ethane",         0.0716, 30.07, 549.92, 707.8, 0.0986, 23.20, 1145.0, 303.0),
        new("C3",  "Propane",        0.1048, 44.10, 666.06, 616.3, 0.1524, 31.64, 1799.0, 416.0),
        new("iC4", "i-Butane",       0.0420, 58.12, 734.65, 529.1, 0.1848, 35.10, 2037.0, 471.0),
        new("nC4", "n-Butane",       0.0420, 58.12, 765.62, 550.7, 0.2010, 36.42, 2153.0, 491.0),
        new("iC5", "i-Pentane",      0.0191, 72.15, 828.77, 490.4, 0.2223, 38.96, 2368.0, 542.0),
        new("nC5", "n-Pentane",      0.0191, 72.15, 845.60, 488.6, 0.2539, 39.36, 2480.0, 557.0),
        new("C6",  "Hexanes",        0.0405, 86.18, 913.40, 436.9, 0.3007, 41.36, 2738.0, 610.0),
        new("C7+", "Heptanes-Plus",  0.3597, 252.0, 1280.0, 260.0, 0.6200, 52.60, 3068.0, 669.0)
    };

    public static IReadOnlyList<CompositionComponent> CreateIdealExample15_1Feed() => new List<CompositionComponent>
    {
        new("C3",  "Propane",   0.20, 44.10, 666.06, 616.3, 0.1524, 31.64, 1799.0, 416.0),
        new("iC4", "i-Butane",  0.10, 58.12, 734.65, 529.1, 0.1848, 35.10, 2037.0, 471.0),
        new("nC4", "n-Butane",  0.10, 58.12, 765.62, 550.7, 0.2010, 36.42, 2153.0, 491.0),
        new("iC5", "i-Pentane", 0.20, 72.15, 828.77, 490.4, 0.2223, 38.96, 2368.0, 542.0),
        new("nC5", "n-Pentane", 0.20, 72.15, 845.60, 488.6, 0.2539, 39.36, 2480.0, 557.0),
        new("C6",  "Hexanes",   0.20, 86.18, 913.40, 436.9, 0.3007, 41.36, 2738.0, 610.0)
    };

    public static double[] ComputeStandingKValues(IReadOnlyList<CompositionComponent> comps, double pressurePsia, double tempF)
    {
        double p = Math.Max(1.0, pressurePsia);
        double tR = tempF + 459.67;
        double a = 1.2 + 0.00045 * p + 15.0e-8 * p * p;
        double c = 0.89 - 0.00017 * p - 3.5e-8 * p * p;

        // Standing Eq. 15-23, 15-24, 15-25 for C7+
        double nC7 = 7.30 + 0.0075 * (tR - 460.0) + 0.0016 * p;
        double bC7 = 1013.0 + 324.0 * nC7 - 4.256 * nC7 * nC7;
        double tbC7 = 301.0 + 59.85 * nC7 - 0.971 * nC7 * nC7;

        var kVals = new double[comps.Count];
        for (int i = 0; i < comps.Count; i++)
        {
            var comp = comps[i];
            double b = comp.Symbol == "C7+" ? bC7 : comp.StandingBi;
            double tb = comp.Symbol == "C7+" ? tbC7 : comp.StandingTbiR;
            double fi = b * (1.0 / Math.Max(40.0, tb) - 1.0 / Math.Max(200.0, tR));
            double k = (1.0 / p) * Math.Pow(10.0, a + c * fi);
            kVals[i] = Math.Clamp(k, 1e-6, 5000.0);
        }
        return kVals;
    }

    /// <summary>
    /// Rachford-Rice flash solver (Tarek Ahmad 3E Eq. 15-16, Example 15-1 & 15-6).
    /// Monotonically bracketed + safeguarded Newton-Raphson.
    /// </summary>
    public static (double Nv, double NL, double[] X, double[] Y) SolveRachfordRice(IReadOnlyList<double> z, IReadOnlyList<double> kVals)
    {
        int n = z.Count;
        double f0 = 0.0, f1 = 0.0;
        for (int i = 0; i < n; i++)
        {
            f0 += z[i] * (kVals[i] - 1.0);
            f1 += z[i] * (1.0 - 1.0 / Math.Max(1e-9, kVals[i]));
        }

        double nv;
        if (f0 <= 0.0)
        {
            nv = 0.0;
        }
        else if (f1 >= 0.0)
        {
            nv = 1.0;
        }
        else
        {
            double lo = 0.0, hi = 1.0;
            nv = 0.5;
            for (int iter = 0; iter < 50; iter++)
            {
                double f = 0.0, df = 0.0;
                for (int i = 0; i < n; i++)
                {
                    double km1 = kVals[i] - 1.0;
                    double denom = 1.0 + nv * km1;
                    f += z[i] * km1 / denom;
                    df -= z[i] * km1 * km1 / (denom * denom);
                }

                if (Math.Abs(f) < 1e-13) break;
                if (f > 0.0) lo = nv;
                else hi = nv;

                double next = Math.Abs(df) > 1e-12 ? nv - f / df : 0.5 * (lo + hi);
                if (next <= lo || next >= hi) next = 0.5 * (lo + hi);
                if (Math.Abs(next - nv) < 1e-13) { nv = next; break; }
                nv = next;
            }
        }

        double nL = 1.0 - nv;
        var x = new double[n];
        var y = new double[n];
        double sumX = 0.0, sumY = 0.0;
        for (int i = 0; i < n; i++)
        {
            double denom = 1.0 + nv * (kVals[i] - 1.0);
            x[i] = Math.Max(0.0, z[i] / Math.Max(1e-12, denom));
            y[i] = Math.Max(0.0, x[i] * kVals[i]);
            sumX += x[i];
            sumY += y[i];
        }
        for (int i = 0; i < n; i++)
        {
            if (sumX > 1e-12) x[i] /= sumX;
            if (sumY > 1e-12) y[i] /= sumY;
        }

        return (nv, nL, x, y);
    }

    public static (double DensityLbFt3, double ApparentMw) ComputeStandingKatzLiquidDensity(
        IReadOnlyList<CompositionComponent> comps,
        IReadOnlyList<double> x,
        double pressurePsia,
        double tempF,
        double c7PlusMw,
        double c7PlusSg)
    {
        double mt = 0.0, mC1 = 0.0, mC2 = 0.0, mC3Plus = 0.0, vC3Plus = 0.0;
        for (int i = 0; i < comps.Count; i++)
        {
            var c = comps[i];
            double mw = c.Symbol == "C7+" ? c7PlusMw : c.MolecularWeight;
            double mi = x[i] * mw;
            mt += mi;
            if (c.Symbol == "C1") mC1 += mi;
            else if (c.Symbol == "C2") mC2 += mi;
            else if (c.Symbol is not "N2" and not "CO2")
            {
                double rhoComp = c.Symbol == "C7+" ? c7PlusSg * 62.4 : c.LiquidDensityLbFt3;
                mC3Plus += mi;
                vC3Plus += mi / Math.Max(15.0, rhoComp);
            }
        }

        double rhoC3Plus = vC3Plus > 1e-9 ? mC3Plus / vC3Plus : 45.0;
        double wC1Pct = mt > 1e-9 ? 100.0 * mC1 / mt : 0.0;
        double wC2Pct = (mt - mC1) > 1e-9 ? 100.0 * mC2 / (mt - mC1) : 0.0;

        // Standing (1977) algebraic Standing-Katz equations (Tarek p.1144-1146)
        double rhoC2Plus = rhoC3Plus * (1.0 - 0.01386 * wC2Pct - 0.000082 * wC2Pct * wC2Pct)
                         + 0.379 * wC2Pct + 0.0042 * wC2Pct * wC2Pct;
        double rhoSc = rhoC2Plus * (1.0 - 0.012 * wC1Pct - 0.000158 * wC1Pct * wC1Pct)
                     + 0.0133 * wC1Pct + 0.00058 * wC1Pct * wC1Pct;
        rhoSc = Math.Clamp(rhoSc, 25.0, 62.0);

        double dpFactor = (0.000167 + 0.016181 * Math.Pow(10.0, -0.0425 * rhoSc)) * pressurePsia
                        - 1e-8 * (0.299 + 263.0 * Math.Pow(10.0, -0.0603 * rhoSc)) * pressurePsia * pressurePsia;

        double tR = tempF + 459.67;
        double rhoPs = rhoSc + Math.Max(0.0, dpFactor);
        double dtFactor = (0.0133 + 152.4 * Math.Pow(Math.Max(20.0, rhoPs), -2.45)) * (tR - 520.0)
                        - (8.1e-6 - 0.0622 * Math.Pow(10.0, -0.0764 * rhoPs)) * Math.Pow(tR - 520.0, 2);

        double rhoFinal = Math.Clamp(rhoPs - dtFactor, 25.0, 62.0);
        return (rhoFinal, Math.Max(16.0, mt));
    }

    public static SeparatorTrainResult ComputeSeparatorTrain(
        MidstreamInputs mid,
        double oilStbdFeed,
        double waterBwpdFeed,
        double wellheadTotalGasMscfd,
        double resBubblePointPsia,
        double resTempF,
        double[]? idealKOverride = null)
    {
        var comps = mid.Composition.Count > 0 ? mid.Composition : CreateDefaultTarek15_6Crude();
        double[] zFeed = comps.Select(c => c.MoleFraction).ToArray();
        double zSum = zFeed.Sum();
        if (zSum > 0) for (int i = 0; i < zFeed.Length; i++) zFeed[i] /= zSum;

        var (rhoRes, maRes) = ComputeStandingKatzLiquidDensity(comps, zFeed, resBubblePointPsia, resTempF, mid.C7PlusMw, mid.C7PlusSg);

        // Enforce sequential pressure cascade HP >= MP >= LP >= Stock Tank
        double pHp = Math.Max(30.0, mid.HpSeparatorPsia);
        double pMp = Math.Clamp(mid.MpSeparatorPsia, 18.0, pHp - 5.0);
        double pLp = Math.Clamp(mid.LpSeparatorPsia, 15.2, pMp - 3.0);
        double pTank = Math.Max(14.7, mid.StockTankPsia);

        var stageDefs = new (string Name, double P, double T)[]
        {
            ("HP Separator", pHp, mid.HpSeparatorTempF),
            ("MP Separator", pMp, mid.MpSeparatorTempF),
            ("LP Separator", pLp, mid.LpSeparatorTempF),
            ("Stock Tank",   pTank, mid.StockTankTempF)
        };

        SeparatorTrainResult EvalTrain(double firstStageP, bool includeDetails)
        {
            double p1 = Math.Max(30.0, firstStageP);
            double p2 = Math.Clamp(mid.MpSeparatorPsia, 18.0, p1 - 5.0);
            double p3 = Math.Clamp(mid.LpSeparatorPsia, 15.2, p2 - 3.0);
            var defs = new (string Name, double P, double T)[]
            {
                ("HP Separator", p1, mid.HpSeparatorTempF),
                ("MP Separator", p2, mid.MpSeparatorTempF),
                ("LP Separator", p3, mid.LpSeparatorTempF),
                ("Stock Tank",   pTank, mid.StockTankTempF)
            };

            double[] currZ = (double[])zFeed.Clone();
            double cumLiqFrac = 1.0;
            double cumVapFrac = 0.0;
            double[] lastX = currZ;
            var stageResults = new List<SeparatorStageResult>(4);

            // First find overall split fractions to distribute physical stream flow rates cleanly
            var rawFlashes = new List<(string Name, double P, double T, double Nv, double NL, double ActualGasFrac, double ActualLiqFrac, double[] Z, double[] K, double[] X, double[] Y)>(4);
            for (int s = 0; s < defs.Length; s++)
            {
                var d = defs[s];
                double[] kVals = (s == 0 && idealKOverride != null && idealKOverride.Length == comps.Count)
                    ? idealKOverride
                    : ComputeStandingKValues(comps, d.P, d.T);
                var (nv, nl, x, y) = SolveRachfordRice(currZ, kVals);
                double actualVap = cumLiqFrac * nv;
                double actualLiq = cumLiqFrac * nl;
                rawFlashes.Add((d.Name, d.P, d.T, nv, nl, actualVap, actualLiq, (double[])currZ.Clone(), kVals, x, y));
                cumVapFrac += actualVap;
                cumLiqFrac = actualLiq;
                currZ = x;
                lastX = x;
            }

            var (rhoSt, maSt) = ComputeStandingKatzLiquidDensity(comps, lastX, pTank, mid.StockTankTempF, mid.C7PlusMw, mid.C7PlusSg);
            double sgSt = rhoSt / 62.4;
            double apiSt = 141.5 / Math.Max(0.55, sgSt) - 131.5;

            // Tarek Eq. 15-42 & 15-43
            double rsCalc = 2130.331 * (cumVapFrac * rhoSt) / Math.Max(1e-6, cumLiqFrac * maSt);
            double boCalc = (maRes * rhoSt) / Math.Max(1e-6, rhoRes * cumLiqFrac * maSt);

            double stockTankOilRate = Math.Max(0.0, oilStbdFeed);
            double flashGasTotalMscfd = stockTankOilRate * rsCalc / 1000.0;
            // Reconcile compositional 3-stage flash gas with wellbore produced GLR without Math.Max masking:
            // excess free/gas-cap gas separates directly in HP Stage 1; if wellbore gas < compositional flash,
            // scale dissolved stage fractions proportionally to conserve total wellhead gas mass.
            double totalGasMscfd = stockTankOilRate <= 1e-6 ? 0.0 : Math.Max(0.0, wellheadTotalGasMscfd);
            double excessHpFreeGas = Math.Max(0.0, totalGasMscfd - flashGasTotalMscfd);
            double flashScale = flashGasTotalMscfd > 1e-6
                ? Math.Min(1.0, totalGasMscfd / flashGasTotalMscfd)
                : 0.0;

            if (includeDetails)
            {
                for (int s = 0; s < rawFlashes.Count; s++)
                {
                    var rf = rawFlashes[s];
                    var (rhoStage, _) = ComputeStandingKatzLiquidDensity(comps, rf.X, rf.P, rf.T, mid.C7PlusMw, mid.C7PlusSg);
                    double apiStage = 141.5 / Math.Max(0.55, rhoStage / 62.4) - 131.5;
                    double baseStageFlash = cumVapFrac > 1e-6
                        ? flashGasTotalMscfd * flashScale * (rf.ActualGasFrac / cumVapFrac)
                        : 0.0;
                    double stageGas = stockTankOilRate <= 1e-6
                        ? 0.0
                        : (s == 0 ? baseStageFlash + excessHpFreeGas : baseStageFlash);
                    double stageOil = stockTankOilRate * (rf.ActualLiqFrac / Math.Max(1e-6, cumLiqFrac));

                    double levelPct = s switch
                    {
                        0 => Math.Clamp(22.0 + (stockTankOilRate + waterBwpdFeed) / 140.0, 18.0, 82.0),
                        1 => Math.Clamp(20.0 + stockTankOilRate / 130.0, 16.0, 76.0),
                        2 => Math.Clamp(18.0 + stockTankOilRate / 120.0, 15.0, 72.0),
                        _ => Math.Clamp(26.0 + stockTankOilRate / 95.0, 20.0, 88.0)
                    };
                    double vesselVolBbl = s == 0 ? 185.0 : s == 1 ? 130.0 : s == 2 ? 95.0 : 1200.0;

                    // Stage water split: HP drops primary free water; residual droplet carryover cascades to MP/LP/Treater
                    double stageWater = s switch
                    {
                        0 => waterBwpdFeed,
                        1 => waterBwpdFeed * 0.14,
                        2 => waterBwpdFeed * 0.04,
                        _ => waterBwpdFeed * 0.005
                    };
                    double liqFlowBpm = Math.Max(0.01, (stageOil + stageWater) / 1440.0);
                    double resTimeMin = stockTankOilRate <= 1e-6
                        ? 480.0
                        : Math.Clamp((vesselVolBbl * levelPct / 100.0) / liqFlowBpm, 1.5, 480.0);

                    var compStates = new List<FlashComponentState>(comps.Count);
                    for (int i = 0; i < comps.Count; i++)
                    {
                        compStates.Add(new FlashComponentState(comps[i].Symbol, rf.Z[i], rf.K[i], rf.X[i], rf.Y[i]));
                    }

                    stageResults.Add(new SeparatorStageResult(
                        rf.Name, rf.P, rf.T, rf.Nv, rf.NL,
                        stageGas, stageOil, stageWater, levelPct, resTimeMin, rhoStage, apiStage, compStates));
                }
            }

            return new SeparatorTrainResult(
                stageResults,
                cumLiqFrac,
                cumVapFrac,
                rsCalc,
                boCalc,
                apiSt,
                rhoSt,
                totalGasMscfd,
                stockTankOilRate,
                p1,
                apiSt,
                Array.Empty<OptimumPsepPoint>());
        }

        var active = EvalTrain(pHp, includeDetails: true);

        // Sweep P1 across 60..780 psia to generate Optimum 1st-Stage Separator Pressure curve (Tarek Fig. 15-7)
        var sweep = new List<OptimumPsepPoint>(13);
        double bestP = pHp, bestApi = -1.0;
        for (int idx = 0; idx < 13; idx++)
        {
            double pTest = 60.0 + idx * 60.0;
            var resSweep = EvalTrain(pTest, includeDetails: false);
            sweep.Add(new OptimumPsepPoint(pTest, resSweep.StockTankApi, resSweep.OverallBoRbStb, resSweep.OverallRsScfStb));
            if (resSweep.StockTankApi > bestApi)
            {
                bestApi = resSweep.StockTankApi;
                bestP = pTest;
            }
        }

        return active with
        {
            OptimumFirstStagePsia = bestP,
            OptimumStockTankApi = bestApi,
            OptimumSweep = sweep
        };
    }

    private static (double PowerHp, int SubStages, double OutletTempF) ComputePolytropicSection(
        double gasMscfd,
        double pSucPsia,
        double pDisPsia,
        double tSucF,
        double gammaG)
    {
        if (gasMscfd <= 1e-6 || pDisPsia <= pSucPsia * 1.01)
            return (0.0, 0, tSucF);

        double ratioTotal = pDisPsia / Math.Max(14.7, pSucPsia);
        int subStages = ratioTotal <= 3.6 ? 1 : ratioTotal <= 12.0 ? 2 : 3;
        double stageRatio = Math.Pow(ratioTotal, 1.0 / subStages);
        const double kPoly = 1.28;
        double zAvg = PvtEngine.DranchukAbuKassemZ(Math.Sqrt(pSucPsia * pDisPsia), Math.Max(85.0, tSucF + 35.0), gammaG);
        double hp = (gasMscfd / 1000.0) * 22.0 * subStages * zAvg
            * ((kPoly / (kPoly - 1.0)) * (Math.Pow(stageRatio, (kPoly - 1.0) / kPoly) - 1.0)) / 0.80;
        double tOutF = Math.Max(tSucF, 95.0) + 18.0 * (stageRatio - 1.0);
        return (hp, subStages, tOutF);
    }

    public static MidstreamResult ComputeAll(SimulationInputs inputs, NodalResult nodal, FlowlineManifoldResult flowline)
    {
        var mid = inputs.Midstream;
        var res = inputs.Reservoir;

        var sepTrain = ComputeSeparatorTrain(
            mid,
            nodal.OperatingOilStbd,
            nodal.OperatingWaterBwpd,
            nodal.OperatingGasMscfd,
            res.BubblePointPressurePsi,
            res.ReservoirTempF);

        // 3. Field Crude Treating: HP Separator Residence Time + Stokes' Law Water Settling -> Treater Inlet BS&W
        var hpStage = sepTrain.Stages[0];
        double hpResMin = hpStage.ResidenceTimeMin;
        double rhoWater = 62.4 * inputs.Wellbore.WaterSpecificGravity;
        double api = sepTrain.StockTankApi;

        double rsHp = PvtEngine.StandingRsScfStb(
            hpStage.PressurePsia, res.BubblePointPressurePsi, res.SolutionGorScfStb,
            res.GasSpecificGravity, res.ApiGravity, hpStage.TempF);
        double muOilHpCp = PvtEngine.OilViscosityCp(
            hpStage.PressurePsia, res.BubblePointPressurePsi, rsHp,
            res.SolutionGorScfStb, res.ApiGravity, hpStage.TempF);
        double muOilHpEng = Math.Max(1e-5, muOilHpCp * 0.000671969);
        double deltaRhoHp = Math.Max(2.0, rhoWater - hpStage.LiquidDensityLbFt3);

        // Choke ΔP shears dispersed droplets slightly smaller; 45-85 um characteristic emulsion cutoff
        double dpMicrons = 85.0 * Math.Clamp(1.0 - 0.00020 * nodal.DeltaP5ChokePsi, 0.55, 1.0);
        double dpFt = dpMicrons * 3.28084e-6;
        double vtHpFps = (32.174 * dpFt * dpFt * deltaRhoHp) / (18.0 * muOilHpEng);
        double hSettleHpFt = Math.Max(0.5, 4.5 * Math.Clamp(hpStage.LiquidLevelPct / 100.0, 0.2, 0.85) * 0.55);
        double nSettleHp = (vtHpFps * hpResMin * 60.0) / hSettleHpFt;

        double inletBsw;
        if (nodal.OperatingOilStbd <= 0.5 || nodal.OperatingWaterBwpd <= 1e-4)
        {
            inletBsw = 0.0;
        }
        else
        {
            double carryoverFrac = Math.Clamp(0.45 * Math.Exp(-0.42 * nSettleHp) + 0.012, 0.008, 0.45);
            double carriedWaterBwpd = nodal.OperatingWaterBwpd * carryoverFrac;
            inletBsw = Math.Clamp(100.0 * carriedWaterBwpd / Math.Max(1e-3, nodal.OperatingOilStbd + carriedWaterBwpd), 0.0, 22.0);
        }

        // Update MP & LP stage water carryover consistently if needed for UI telemetry
        double mpCarryBwpd = nodal.OperatingOilStbd <= 0.5 ? 0.0 : nodal.OperatingOilStbd * (inletBsw / 100.0);
        var updatedStages = sepTrain.Stages.ToList();
        if (updatedStages.Count >= 3)
        {
            updatedStages[1] = updatedStages[1] with { WaterRateBwpd = mpCarryBwpd * 1.4 };
            updatedStages[2] = updatedStages[2] with { WaterRateBwpd = mpCarryBwpd };
            sepTrain = sepTrain with { Stages = updatedStages };
        }

        double deadMuo = PvtEngine.BeggsRobinsonDeadOilViscosityCp(api, mid.TreaterTempF);
        double bswFrac = inletBsw / 100.0;
        double emulsionVisc = deadMuo * (1.0 + 2.5 * bswFrac + 10.0 * bswFrac * bswFrac);
        double muTreatEng = Math.Max(1e-5, emulsionVisc * 0.000671969);
        double deltaRhoTreat = Math.Max(2.0, rhoWater - sepTrain.StockTankDensityLbFt3);

        // Residual droplets entering the Heater-Treater are finer (~22 um) than primary HP separator drops;
        // electrostatic coalescence + heating accelerate effective Stokes settling across the treater bed.
        double dpTreatFt = 22.0 * 3.28084e-6;
        double vtTreaterFps = (32.174 * dpTreatFt * dpTreatFt * deltaRhoTreat) / (18.0 * muTreatEng);

        double treatResMin = nodal.OperatingOilStbd <= 0.5
            ? 60.0
            : Math.Clamp((24.0 * 0.65) / Math.Max(0.02, nodal.OperatingOilStbd / 1440.0), 3.0, 60.0);
        double elecCoalesceBoost = 4.2 + 0.035 * Math.Max(0.0, mid.TreaterTempF - 80.0);
        double nSettleTreat = (vtTreaterFps * treatResMin * 60.0 * elecCoalesceBoost) / 2.0;
        double bswRemovalEff = inletBsw <= 1e-6
            ? 1.0
            : Math.Clamp(1.0 - 0.52 * Math.Exp(-0.85 * nSettleTreat), 0.55, 0.985);
        double outletBsw = inletBsw <= 1e-6 ? 0.0 : Math.Clamp(inletBsw * (1.0 - bswRemovalEff), 0.04, 5.0);

        double washWaterRate = nodal.OperatingOilStbd * (mid.WashWaterPct / 100.0);
        double tempBoost = Math.Clamp((mid.TreaterTempF - 80.0) / 95.0, 0.1, 1.3);
        double saltRemovalEff = Math.Clamp(0.75 + 0.03 * mid.WashWaterPct + 0.04 * tempBoost, 0.70, 0.96);
        double outletSaltPtb = nodal.OperatingOilStbd <= 0.5
            ? 0.0
            : Math.Clamp(mid.FeedSaltPtb * (1.0 - saltRemovalEff), 1.5, mid.FeedSaltPtb);

        double inletT = mid.LpSeparatorTempF;
        double deltaT = Math.Max(0.0, mid.TreaterTempF - inletT);
        double massOilLbHr = nodal.OperatingOilStbd * (sepTrain.StockTankDensityLbFt3 * 5.6146) / 24.0;
        double heatDutyMMBtuHr = (massOilLbHr * 0.48 * deltaT + washWaterRate * 350.4 / 24.0 * 1.0 * deltaT) / 1.0e6;
        bool treaterSpecMet = nodal.OperatingOilStbd > 0.5 && outletBsw <= 0.5 && outletSaltPtb <= 10.0;

        var treater = new TreaterDesalterResult(
            nodal.OperatingOilStbd,
            inletBsw,
            outletBsw,
            mid.TreaterTempF,
            heatDutyMMBtuHr,
            mid.FeedSaltPtb,
            outletSaltPtb,
            emulsionVisc,
            washWaterRate,
            treaterSpecMet,
            hpResMin,
            vtTreaterFps);

        // 4. Produced Water Conditioning (Skim Vessel + Hydrocyclone)
        double totalWaterIn = nodal.OperatingWaterBwpd + washWaterRate * 0.95;
        double dpHydro = Math.Clamp(mid.HydrocycloneDeltaPPsi, 5.0, 80.0);
        double hydroEff = totalWaterIn < 1.0 ? 0.98 : Math.Clamp(0.82 + 0.14 * (1.0 - Math.Exp(-dpHydro / 16.0)), 0.75, 0.985);
        double oilInWaterOut = totalWaterIn < 0.1 ? 0.0 : mid.FeedOilInWaterPpm * (1.0 - hydroEff);
        double recoveredSkimOil = totalWaterIn * (mid.FeedOilInWaterPpm - oilInWaterOut) * 1e-6;
        bool waterSpecMet = oilInWaterOut <= 29.0;

        var prodWater = new ProducedWaterResult(
            totalWaterIn,
            mid.FeedOilInWaterPpm,
            oilInWaterOut,
            hydroEff * 100.0,
            dpHydro,
            recoveredSkimOil,
            waterSpecMet);

        // 5. Gas Conditioning: Stage-by-Stage Flash-Gas Recompression (Tank VRU -> LP -> MP -> HP -> Sales) + TEG
        double gasTotalMscfd = sepTrain.TotalGasMscfd;
        double gasMmsfd = gasTotalMscfd / 1000.0;
        double scrubberCondensate = gasMmsfd * 14.5 * Math.Clamp((100.0 - mid.HpSeparatorTempF) / 40.0 + 0.6, 0.4, 2.0);

        double pHp = sepTrain.Stages[0].PressurePsia;
        double pMp = sepTrain.Stages[1].PressurePsia;
        double pLp = sepTrain.Stages[2].PressurePsia;
        double pTank = sepTrain.Stages[3].PressurePsia;

        double qHp = sepTrain.Stages[0].GasRateMscfd;
        double qMp = sepTrain.Stages[1].GasRateMscfd;
        double qLp = sepTrain.Stages[2].GasRateMscfd;
        double qTank = sepTrain.Stages.Count > 3 ? sepTrain.Stages[3].GasRateMscfd : 0.0;

        double pDis = Math.Max(pHp * 1.1, mid.CompressorDischargePsia);

        // Recompress VRU + LP -> MP -> HP, then combine with HP gas to CompressorDischargePsia
        var (vruHp, _, _) = ComputePolytropicSection(qTank, pTank, pLp, sepTrain.Stages[3].TempF, res.GasSpecificGravity);
        double qLpTotal = qLp + qTank;
        var (lpToMpHp, stgLp, _) = ComputePolytropicSection(qLpTotal, pLp, pMp, sepTrain.Stages[2].TempF, res.GasSpecificGravity);
        double qMpTotal = qLpTotal + qMp;
        var (mpToHpHp, stgMp, _) = ComputePolytropicSection(qMpTotal, pMp, pHp, sepTrain.Stages[1].TempF, res.GasSpecificGravity);
        double qHpTotal = qMpTotal + qHp;
        var (hpToSalesHp, stgHp, outletGasTempF) = ComputePolytropicSection(qHpTotal, pHp, pDis, sepTrain.Stages[0].TempF, res.GasSpecificGravity);

        double compHp = vruHp + lpToMpHp + mpToHpHp + hpToSalesHp;
        int compStages = Math.Max(1, stgLp + stgMp + stgHp);

        double tegWaterIn = 48.0 * Math.Clamp(110.0 / Math.Max(40.0, pHp * 0.5), 0.5, 2.2);
        double reqTegGpm = Math.Max(1.0, gasMmsfd * 3.2);
        double tegFactor = Math.Clamp(mid.TegCirculationGpm / reqTegGpm, 0.2, 2.5);
        double tegWaterOut = gasTotalMscfd <= 1e-6 ? 0.0 : Math.Clamp(tegWaterIn * Math.Exp(-2.3 * tegFactor), 1.8, tegWaterIn);
        bool gasSpecMet = tegWaterOut <= 7.0 && pDis >= 600.0;

        var gasCond = new GasConditioningResult(
            gasTotalMscfd,
            scrubberCondensate,
            pLp,
            pDis,
            compStages,
            compHp,
            outletGasTempF,
            tegWaterIn,
            tegWaterOut,
            mid.TegCirculationGpm,
            gasSpecMet,
            pHp,
            vruHp + lpToMpHp,
            mpToHpHp,
            hpToSalesHp);

        // 6. Storage Tanks, LACT Custody Transfer & Export Pipeline (End of Midstream)
        double netOilOut = nodal.OperatingOilStbd + recoveredSkimOil * 0.9;
        double tankCapacity = Math.Max(5000.0, Math.Ceiling(netOilOut * 3.0 / 1000.0) * 1000.0);
        double tankLevel = Math.Clamp(32.0 + (netOilOut / Math.Max(500.0, tankCapacity * 0.25)) * 28.0, 20.0, 88.0);
        double vaporRecovery = qTank; // Tank VRU Mscf/d reconciled directly with Stage 4 Stock Tank flash
        double lactFactor = 0.9985 + 0.0005 * Math.Sin((api - 35.0) * 0.1);
        double netStdOil = netOilOut * (1.0 - outletBsw / 100.0);

        double pipeIdIn = Math.Max(3.0, mid.ExportPipelineIdIn);
        double pipeIdFt = pipeIdIn / 12.0;
        double pipeLenFt = Math.Max(528.0, mid.ExportPipelineLengthMiles * 5280.0);
        double rhoOilExport = sepTrain.StockTankDensityLbFt3;
        double velExportFps = (netStdOil * 5.6146 / 86400.0) / (Math.PI * pipeIdFt * pipeIdFt / 4.0);
        double reExport = Math.Max(100.0, rhoOilExport * velExportFps * pipeIdFt / (Math.Max(0.2, emulsionVisc) * 0.000672));
        double fExport = 0.016 + 0.25 / Math.Pow(reExport, 0.25);
        double dpExport = netStdOil < 1.0 ? 0.0 : (fExport * (pipeLenFt / pipeIdFt) * rhoOilExport * velExportFps * velExportFps) / (144.0 * 2.0 * 32.174);
        double pumpDischargePsia = netStdOil < 1.0 ? 14.7 : mid.ExportTargetPsia + dpExport;
        double pumpHeadPsi = netStdOil < 1.0 ? 0.0 : Math.Max(10.0, pumpDischargePsia - 14.7);
        double pumpHp = netStdOil < 1.0 ? 0.0 : (netStdOil / 34.286) * pumpHeadPsi / (1714.0 * 0.74);
        bool custodyReady = treaterSpecMet && netStdOil > 5.0;

        var export = new StorageLactExportResult(
            netOilOut,
            tankLevel,
            tankCapacity,
            vaporRecovery,
            netStdOil,
            lactFactor,
            pumpHeadPsi,
            pumpHp,
            pumpDischargePsia,
            mid.ExportTargetPsia,
            dpExport,
            custodyReady);

        return new MidstreamResult(flowline, sepTrain, treater, prodWater, gasCond, export);
    }
}
