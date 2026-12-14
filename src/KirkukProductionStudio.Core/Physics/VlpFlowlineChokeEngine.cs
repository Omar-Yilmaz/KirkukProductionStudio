using KirkukProductionStudio.Core.Models;

namespace KirkukProductionStudio.Core.Physics;

public static class VlpFlowlineChokeEngine
{
    private const double Gravity = 32.174;
    private const double PipeRoughnessFt = 0.00015; // Commercial steel tubing/flowline

    private readonly record struct BeggsBrillSegmentState(
        double DpDzElev,
        double DpDzFric,
        double DpDzAcc,
        double MixtureDensityLbFt3,
        double LiquidHoldup,
        double GasVoidFraction,
        double MixtureVelocityFps,
        string FlowRegime);

    public static double OpeningPctToBean64(double openingPct)
        => Math.Clamp(4.0 + 0.60 * Math.Clamp(openingPct, 0.0, 100.0), 4.0, 64.0);

    public static double Bean64ToOpeningPct(double bean64)
        => Math.Clamp((bean64 - 4.0) / 0.60, 0.0, 100.0);

    private static double MapOpeningToEffectiveBean64(double openPct)
    {
        if (openPct <= 82.0)
            return Math.Clamp(OpeningPctToBean64(openPct), 4.0, 53.2);

        double t = (openPct - 82.0) / 18.0;
        double smooth = t * t * (3.0 - 2.0 * t);
        return 53.2 + 96.8 * smooth;
    }

    private static double SmoothStep(double x, double edge0, double edge1)
    {
        if (Math.Abs(edge1 - edge0) < 1e-12) return x >= edge1 ? 1.0 : 0.0;
        double t = Math.Clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
        return t * t * (3.0 - 2.0 * t);
    }

    private static double MoodyFrictionFactor(double reynolds, double relRoughness)
    {
        double re = Math.Max(20.0, reynolds);
        double fLam = 64.0 / re;
        double logArg = Math.Max(1e-8, relRoughness / 3.7 + 5.74 / Math.Pow(re, 0.9));
        double denom = Math.Log10(logArg);
        double fTurb = 0.25 / Math.Max(0.04, denom * denom);
        double wTurb = SmoothStep(re, 2000.0, 2400.0);
        return (1.0 - wTurb) * Math.Min(fLam, 1.5) + wTurb * fTurb;
    }

    private static double ComputeRegimeHoldup(
        int regimeType, // 0 = Segregated, 1 = Intermittent, 2 = Distributed
        double lambdaL,
        double nFr,
        double nLv,
        double thetaRad)
    {
        double a, b, c;
        switch (regimeType)
        {
            case 0: // Segregated
                a = 0.980; b = 0.4846; c = 0.0868;
                break;
            case 1: // Intermittent
                a = 0.845; b = 0.5351; c = 0.0173;
                break;
            default: // Distributed
                a = 1.065; b = 0.5824; c = 0.0609;
                break;
        }

        double hl0 = a * Math.Pow(lambdaL, b) / Math.Pow(Math.Max(1e-4, nFr), c);
        hl0 = Math.Clamp(Math.Max(lambdaL, hl0), lambdaL, 1.0);

        if (regimeType == 2 || thetaRad <= 1e-5)
            return hl0;

        // Uphill inclination factor C and angle multiplier psi (Beggs & Brill 1973)
        double dP, eP, fP, gP;
        if (regimeType == 0)
        {
            dP = 0.011; eP = -3.768; fP = 3.539; gP = -1.614;
        }
        else
        {
            dP = 2.96; eP = 0.305; fP = -0.4473; gP = 0.0978;
        }

        double arg = dP * Math.Pow(lambdaL, eP) * Math.Pow(Math.Max(1e-4, nLv), fP) * Math.Pow(Math.Max(1e-4, nFr), gP);
        double cFac = Math.Max(0.0, (1.0 - lambdaL) * Math.Log(Math.Max(1e-12, arg)));
        double sin18 = Math.Sin(1.8 * thetaRad);
        double psi = 1.0 + cFac * (sin18 - (sin18 * sin18 * sin18) / 3.0);
        return Math.Clamp(hl0 * Math.Max(0.5, psi), lambdaL, 1.0);
    }

    private static BeggsBrillSegmentState EvaluateBeggsBrillSegment(
        double pPsia,
        double tempF,
        double dFt,
        double thetaRad,
        double qLiquidBpd,
        double glrScfStb,
        double pbActivePsi,
        ReservoirInputs res,
        double waterSg)
    {
        double wcFrac = Math.Clamp(res.WaterCutPct / 100.0, 0.0, 0.98);
        double fo = 1.0 - wcFrac;
        double gammaO = PvtEngine.ApiToSpecificGravity(res.ApiGravity);
        double p = Math.Max(14.7, pPsia);
        double rsb = Math.Max(10.0, res.SolutionGorScfStb);
        double pb = Math.Max(14.7, pbActivePsi);

        double rs = PvtEngine.StandingRsScfStb(p, pb, rsb, res.GasSpecificGravity, res.ApiGravity, tempF);
        double co = PvtEngine.VasquezBeggsCoPerPsi(p, rsb, res.ApiGravity, res.GasSpecificGravity, tempF);
        double bob = PvtEngine.StandingBoRbStb(rsb, res.GasSpecificGravity, gammaO, tempF);
        double bo = p <= pb
            ? PvtEngine.StandingBoRbStb(rs, res.GasSpecificGravity, gammaO, tempF)
            : bob * Math.Exp(-co * (p - pb));

        double rhoO = PvtEngine.OilDensityLbFt3(gammaO, res.GasSpecificGravity, rs, bo);
        double rhoW = 62.4 * waterSg;
        double rhoL = fo * rhoO + wcFrac * rhoW;

        double muO = PvtEngine.OilViscosityCp(p, pb, rs, rsb, res.ApiGravity, tempF);
        double muW = PvtEngine.WaterViscosityCp(tempF);
        double muL = fo * muO + wcFrac * muW;

        double areaFt2 = Math.PI * dFt * dFt / 4.0;
        double qL = Math.Max(0.0, qLiquidBpd);
        if (qL <= 1e-4)
        {
            return new BeggsBrillSegmentState(0.0, 0.0, 0.0, rhoL, 1.0, 0.0, 0.0, "Shut-In (Static)");
        }

        double volLiqPerStb = 5.6146 * (fo * bo + wcFrac * 1.02);
        double freeGlr = Math.Max(0.0, glrScfStb - fo * rs);

        double z = PvtEngine.DranchukAbuKassemZ(p, tempF, res.GasSpecificGravity);
        double bg = PvtEngine.BgFt3Scf(z, tempF, p);
        double volGasPerStb = bg * freeGlr;

        double vsl = (qL * volLiqPerStb / 86400.0) / areaFt2;
        double vsg = (qL * volGasPerStb / 86400.0) / areaFt2;
        double vm = vsl + vsg;

        // Pure single-phase liquid regime (zero free gas)
        if (vsg <= 1e-6 || freeGlr <= 1e-4)
        {
            double reL = (1488.0 * rhoL * vsl * dFt) / Math.Max(0.05, muL);
            double fL = MoodyFrictionFactor(reL, PipeRoughnessFt / dFt);
            double dpElev = (rhoL * Math.Sin(thetaRad)) / 144.0;
            double dpFric = (fL * rhoL * vsl * vsl) / (144.0 * 2.0 * Gravity * dFt);
            return new BeggsBrillSegmentState(dpElev, dpFric, 0.0, rhoL, 1.0, 0.0, vsl, "1-Phase Liquid");
        }

        double rhoG = PvtEngine.GasDensityLbFt3(p, tempF, res.GasSpecificGravity, z);
        double muG = PvtEngine.GasViscosityCp(p, tempF, res.GasSpecificGravity, z);
        double sigmaL = PvtEngine.SurfaceTensionDyneCm(p, res.ApiGravity, tempF, wcFrac);

        double lambdaL = Math.Clamp(vsl / Math.Max(1e-6, vm), 1e-4, 0.9999);
        double nFr = (vm * vm) / (Gravity * dFt);
        double nLv = 1.938 * vsl * Math.Pow(Math.Max(1.0, rhoL) / Math.Max(1.0, sigmaL), 0.25);

        // Beggs & Brill (1973) transition boundaries
        double l1 = 316.0 * Math.Pow(lambdaL, 0.302);
        double l2 = 0.0009252 * Math.Pow(lambdaL, -2.4684);
        double l3 = 0.10 * Math.Pow(lambdaL, -1.4516);
        double l4 = 0.50 * Math.Pow(lambdaL, -6.738);

        double hlSeg = ComputeRegimeHoldup(0, lambdaL, nFr, nLv, thetaRad);
        double hlInt = ComputeRegimeHoldup(1, lambdaL, nFr, nLv, thetaRad);
        double hlDist = ComputeRegimeHoldup(2, lambdaL, nFr, nLv, thetaRad);

        // Smooth C1 regime blending across boundaries so Nodal bisection has zero non-monotonic step jumps
        double lnFr = Math.Log(Math.Max(1e-6, nFr));
        double lnL1 = Math.Log(Math.Max(1e-6, l1));
        double lnL2 = Math.Log(Math.Max(1e-6, l2));
        double lnL3 = Math.Log(Math.Max(1e-6, l3));
        double lnL4 = Math.Log(Math.Max(1e-6, l4));

        const double band = 0.08;
        double wLam01 = SmoothStep(lambdaL, 0.0085, 0.0115);
        double wLam40 = SmoothStep(lambdaL, 0.37, 0.43);

        // Transition weight for lambdaL >= 0.01: 0 at L2 (Seg), 1 at L3 (Int)
        double aTrans = Math.Clamp((l3 - nFr) / Math.Max(1e-6, l3 - l2), 0.0, 1.0);
        double wAboveL2 = SmoothStep(lnFr, lnL2 - band, lnL2 + band);
        double wAboveL3 = SmoothStep(lnFr, lnL3 - band, lnL3 + band);
        double wAboveL1 = SmoothStep(lnFr, lnL1 - band, lnL1 + band);
        double wAboveL4 = SmoothStep(lnFr, lnL4 - band, lnL4 + band);

        // Low lambdaL (< 0.01): Segregated below L1, Distributed above L1
        double hlLowLam = (1.0 - wAboveL1) * hlSeg + wAboveL1 * hlDist;

        // Mid/High lambdaL (>= 0.01): Segregated (<L2) -> Transition (L2..L3) -> Intermittent -> Distributed (>L1 or >L4)
        double hlTrans = aTrans * hlSeg + (1.0 - aTrans) * hlInt;
        double hlPreDist = (1.0 - wAboveL2) * hlSeg + wAboveL2 * ((1.0 - wAboveL3) * hlTrans + wAboveL3 * hlInt);
        double wToDistHigh = (1.0 - wLam40) * wAboveL1 + wLam40 * wAboveL4;
        double hlHighLam = (1.0 - wToDistHigh) * hlPreDist + wToDistHigh * hlDist;

        double hl = Math.Clamp((1.0 - wLam01) * hlLowLam + wLam01 * hlHighLam, lambdaL, 1.0);

        // Dominant physical regime label for telemetry & visualization
        string regime;
        if (lambdaL < 0.01)
            regime = nFr < l1 ? "Segregated" : "Distributed Bubble";
        else if (nFr < l2)
            regime = "Segregated";
        else if (nFr <= l3)
            regime = "Transition";
        else if ((lambdaL < 0.4 && nFr <= l1) || (lambdaL >= 0.4 && nFr <= l4))
            regime = "Intermittent / Slug";
        else
            regime = "Distributed Bubble";

        // Two-phase friction multiplier e^S
        double rhoNs = rhoL * lambdaL + rhoG * (1.0 - lambdaL);
        double muNs = muL * lambdaL + muG * (1.0 - lambdaL);
        double reNs = (1488.0 * rhoNs * vm * dFt) / Math.Max(0.01, muNs);
        double fn = MoodyFrictionFactor(reNs, PipeRoughnessFt / dFt);

        double y = lambdaL / Math.Max(1e-4, hl * hl);
        double sExp;
        if (y <= 1.0)
        {
            sExp = 0.0;
        }
        else if (y < 1.2)
        {
            sExp = Math.Log(Math.Max(1.0, 2.2 * y - 1.2));
        }
        else
        {
            double lnY = Math.Log(y);
            double denom = -0.0523 + 3.182 * lnY - 0.8725 * lnY * lnY + 0.01853 * Math.Pow(lnY, 4);
            sExp = Math.Abs(denom) < 0.05 ? 0.0 : lnY / denom;
        }
        sExp = Math.Clamp(sExp, -2.5, 4.5);
        double ftp = fn * Math.Exp(sExp);

        double rhoSlip = rhoL * hl + rhoG * (1.0 - hl);
        double ek = Math.Clamp((rhoSlip * vm * vsg) / (144.0 * Gravity * p), 0.0, 0.75);

        double baseElev = (rhoSlip * Math.Sin(thetaRad)) / 144.0;
        double baseFric = (ftp * rhoNs * vm * vm) / (144.0 * 2.0 * Gravity * dFt);
        double totalGrad = (baseElev + baseFric) / (1.0 - ek);
        double accGrad = totalGrad - (baseElev + baseFric);

        return new BeggsBrillSegmentState(
            baseElev,
            baseFric,
            accGrad,
            rhoSlip,
            hl,
            Math.Clamp(1.0 - hl, 0.0, 1.0),
            vm,
            regime);
    }

    public static FlowlineManifoldResult ComputeHorizontalFlowline(
        MidstreamInputs mid,
        ReservoirInputs res,
        double qLiquidBpd,
        double glrScfStb,
        double sepPressurePsia)
    {
        double dfIn = Math.Max(1.0, mid.FlowlineIdIn);
        double dfFt = dfIn / 12.0;
        double lfFt = Math.Max(0.0, mid.FlowlineLengthFt);
        double tempF = Math.Max(60.0, mid.HpSeparatorTempF);
        double pb = Math.Max(14.7, res.BubblePointPressurePsi);

        if (qLiquidBpd <= 0.1)
        {
            var stat = EvaluateBeggsBrillSegment(sepPressurePsia, tempF, dfFt, 0.0, 0.0, glrScfStb, pb, res, 1.05);
            double veStat = mid.Api14ECFactor / Math.Sqrt(Math.Max(0.5, stat.MixtureDensityLbFt3));
            return new FlowlineManifoldResult(
                sepPressurePsia,
                sepPressurePsia,
                0.0,
                200.0,
                200.0 + lfFt,
                0.0,
                veStat,
                0.0,
                "Static (No Flow)",
                false);
        }

        // Segment-by-segment horizontal Beggs & Brill (theta = 0) with Heun midpoint integration
        const int segs = 12;
        double dl = lfFt / segs;
        double p = Math.Max(14.7, sepPressurePsia);
        double rhoSum = 0.0;
        double vmLast = 0.0;
        string regimeLast = "Segregated";

        for (int i = 1; i <= segs; i++)
        {
            var s1 = EvaluateBeggsBrillSegment(p, tempF, dfFt, 0.0, qLiquidBpd, glrScfStb, pb, res, 1.05);
            double dp1 = (s1.DpDzElev + s1.DpDzFric + s1.DpDzAcc) * dl;
            double pMid = p + 0.5 * dp1;
            var sMid = EvaluateBeggsBrillSegment(pMid, tempF, dfFt, 0.0, qLiquidBpd, glrScfStb, pb, res, 1.05);
            double dpSeg = Math.Max(0.0, (sMid.DpDzElev + sMid.DpDzFric + sMid.DpDzAcc) * dl);

            p += dpSeg;
            rhoSum += sMid.MixtureDensityLbFt3;
            vmLast = sMid.MixtureVelocityFps;
            regimeLast = sMid.FlowRegime;
        }

        double dpFlowline = Math.Clamp(p - sepPressurePsia, 0.0, 1800.0);
        double pManifold = sepPressurePsia + dpFlowline;
        double avgRho = rhoSum / segs;

        // API RP 14E Erosional Velocity: Ve = C / sqrt(rho_m)
        double veFps = mid.Api14ECFactor / Math.Sqrt(Math.Max(0.5, avgRho));
        double erosionalRatio = vmLast / Math.Max(0.1, veFps);

        double avgGrad = lfFt > 1.0 ? dpFlowline / lfFt : 0.02;
        double leqSep = Math.Clamp(sepPressurePsia / Math.Max(0.005, avgGrad), 200.0, 12000.0);

        return new FlowlineManifoldResult(
            pManifold,
            sepPressurePsia,
            dpFlowline,
            leqSep,
            leqSep + lfFt,
            vmLast,
            veFps,
            erosionalRatio,
            regimeLast,
            erosionalRatio >= 1.0);
    }

    public static (double PwhPsia, double DeltaPChokePsi, double CritRatio, bool IsCritical, double JtCoolF) ComputeChokeUpstreamPressure(
        double downstreamPsia,
        double qLiquidBpd,
        double glrScfStb,
        ChokeInputs choke,
        ReservoirInputs? resOverride = null,
        double upstreamTempF = 120.0,
        double openingPctOverride = -1.0)
    {
        var res = resOverride ?? new ReservoirInputs();
        double openPct = Math.Clamp(openingPctOverride >= 0.0 ? openingPctOverride : choke.OpeningPct, 0.0, 100.0);
        if (openPct <= 0.5)
        {
            double shutPwh = downstreamPsia + 250.0;
            return (shutPwh, 250.0, 0.05, true, 0.0);
        }

        double qL = Math.Max(0.0, qLiquidBpd);
        if (qL <= 0.1)
        {
            return (downstreamPsia, 0.0, 1.0, false, 0.0);
        }

        double s64 = MapOpeningToEffectiveBean64(openPct);
        double dChokeFt = s64 / (64.0 * 12.0);
        double areaFt2 = Math.PI * dChokeFt * dChokeFt / 4.0;
        double cd = Math.Clamp(choke.DischargeCoeff, 0.5, 1.0);

        double wcFrac = Math.Clamp(res.WaterCutPct / 100.0, 0.0, 0.98);
        double fo = 1.0 - wcFrac;
        double gammaO = PvtEngine.ApiToSpecificGravity(res.ApiGravity);
        double pb = Math.Max(14.7, res.BubblePointPressurePsi);
        double rsb = Math.Max(10.0, res.SolutionGorScfStb);

        double massPerStbTotal = 350.376 * (fo * gammaO + wcFrac * 1.05) + 0.0763 * res.GasSpecificGravity * Math.Max(0.0, glrScfStb);
        double mDotTarget = (qL * massPerStbTotal) / 86400.0;

        double EvalSachdevaMassRate(double p1Psia, out double critRatioOut, out bool isCritOut)
        {
            double p1 = Math.Max(14.7, p1Psia);
            double rs = PvtEngine.StandingRsScfStb(p1, pb, rsb, res.GasSpecificGravity, res.ApiGravity, upstreamTempF);
            double co = PvtEngine.VasquezBeggsCoPerPsi(p1, rsb, res.ApiGravity, res.GasSpecificGravity, upstreamTempF);
            double bob = PvtEngine.StandingBoRbStb(rsb, res.GasSpecificGravity, gammaO, upstreamTempF);
            double bo = p1 <= pb
                ? PvtEngine.StandingBoRbStb(rs, res.GasSpecificGravity, gammaO, upstreamTempF)
                : bob * Math.Exp(-co * (p1 - pb));

            double rhoO = PvtEngine.OilDensityLbFt3(gammaO, res.GasSpecificGravity, rs, bo);
            double volL = 5.6146 * (fo * bo + wcFrac * 1.02);
            double mL = 5.6146 * (fo * bo * rhoO + wcFrac * 1.02 * 62.4 * 1.05);
            double rhoL = mL / Math.Max(1e-4, volL);
            double vL = 1.0 / rhoL;

            double freeGlr = Math.Max(0.0, glrScfStb - fo * rs);
            double mG = 0.0763 * res.GasSpecificGravity * freeGlr;
            double xg = mG / Math.Max(1e-6, mG + mL);

            double yActual = Math.Clamp(downstreamPsia / p1, 0.01, 1.0);
            if (xg <= 1e-5)
            {
                // Single-phase liquid orifice flow limit
                double g2Liq = Math.Sqrt(Math.Max(0.0, 2.0 * Gravity * 144.0 * Math.Max(0.0, p1 - downstreamPsia) * rhoL));
                critRatioOut = 0.0;
                isCritOut = false;
                return cd * areaFt2 * g2Liq;
            }

            double z1 = PvtEngine.DranchukAbuKassemZ(p1, upstreamTempF, res.GasSpecificGravity);
            double rhoG1 = PvtEngine.GasDensityLbFt3(p1, upstreamTempF, res.GasSpecificGravity, z1);
            double vg1 = 1.0 / Math.Max(1e-4, rhoG1);

            const double kGas = 1.28;
            const double cpGas = 0.53;
            const double cvGas = cpGas / kGas;
            double cpLiq = fo * 0.48 + wcFrac * 1.0;
            double nPoly = 1.0 + (xg * (cpGas - cvGas)) / Math.Max(1e-4, xg * cvGas + (1.0 - xg) * cpLiq);
            nPoly = Math.Clamp(nPoly, 1.02, kGas);

            double FluxSq(double y)
            {
                double yc = Math.Clamp(y, 0.02, 0.9999);
                double vm2 = xg * vg1 * Math.Pow(yc, -1.0 / nPoly) + (1.0 - xg) * vL;
                double num = (1.0 - xg) * vL * (1.0 - yc)
                    + (nPoly / (nPoly - 1.0)) * xg * vg1 * (1.0 - Math.Pow(yc, (nPoly - 1.0) / nPoly));
                return Math.Max(0.0, 2.0 * Gravity * 144.0 * p1 * num / Math.Max(1e-8, vm2 * vm2));
            }

            // Golden-section search for exact Sachdeva critical pressure ratio yc maximizing G2(y)
            double a = 0.08, b = 0.96;
            const double invPhi = 0.6180339887498949;
            double c = b - invPhi * (b - a);
            double d = a + invPhi * (b - a);
            double fc = FluxSq(c);
            double fd = FluxSq(d);
            for (int it = 0; it < 26; it++)
            {
                if (fc < fd)
                {
                    a = c;
                    c = d;
                    fc = fd;
                    d = a + invPhi * (b - a);
                    fd = FluxSq(d);
                }
                else
                {
                    b = d;
                    d = c;
                    fd = fc;
                    c = b - invPhi * (b - a);
                    fc = FluxSq(c);
                }
            }
            double yCrit = 0.5 * (a + b);
            critRatioOut = yCrit;
            isCritOut = yActual <= yCrit;

            double yEval = Math.Max(yActual, yCrit);
            double g2 = Math.Sqrt(FluxSq(yEval));
            return cd * areaFt2 * g2;
        }

        // Solve monotonically for upstream Pwh >= downstreamPsia where Sachdeva mDot == mDotTarget
        double lo = downstreamPsia + 0.05;
        double hi = Math.Max(downstreamPsia + 25.0, downstreamPsia * 1.4);
        for (int expand = 0; expand < 16; expand++)
        {
            if (EvalSachdevaMassRate(hi, out _, out _) >= mDotTarget || hi >= 15000.0)
                break;
            lo = hi;
            hi *= 1.65;
        }

        double pwh = hi;
        if (EvalSachdevaMassRate(lo, out _, out _) >= mDotTarget)
        {
            pwh = lo;
        }
        else
        {
            for (int iter = 0; iter < 36; iter++)
            {
                double mid = 0.5 * (lo + hi);
                double mMid = EvalSachdevaMassRate(mid, out _, out _);
                if (mMid < mDotTarget) lo = mid;
                else hi = mid;
            }
            pwh = 0.5 * (lo + hi);
        }

        EvalSachdevaMassRate(pwh, out double yCritFinal, out bool isCrit);
        double dpChoke = Math.Max(0.0, pwh - downstreamPsia);
        double actualRatio = downstreamPsia / Math.Max(14.7, pwh);
        double jtCool = Math.Max(0.0, PvtEngine.ComputeChokeJouleThomsonDropF(res, pwh, downstreamPsia, upstreamTempF, glrScfStb));

        return (pwh, dpChoke, actualRatio, isCrit, jtCool);
    }

    public static (double PwfPsi, double HydroPsi, double FricPsi, double AccPsi, double AvgRhoM, double AvgHoldup, List<DepthPressurePoint> Profile)
        TraverseVerticalTubing(
            WellboreInputs well,
            ReservoirInputs res,
            double wellheadPressurePsi,
            double qLiquidBpd,
            double pbActivePsi)
    {
        double dTotal = Math.Max(100.0, well.TubingDepthFt);
        double dIn = Math.Max(1.0, well.TubingIdIn);
        double dFt = dIn / 12.0;
        double thetaRad = Math.Clamp(well.DeviationDeg, 10.0, 90.0) * Math.PI / 180.0;
        double sinTheta = Math.Sin(thetaRad);
        double wcFrac = Math.Clamp(res.WaterCutPct / 100.0, 0.0, 0.98);
        double fo = 1.0 - wcFrac;
        double gammaO = PvtEngine.ApiToSpecificGravity(res.ApiGravity);
        double glr = Math.Max(10.0, well.GlrScfStb);
        double rsbTubing = well.VlpMethod == VlpCorrelationKind.GilbertChart
            ? Math.Min(res.SolutionGorScfStb, 0.22 * glr / Math.Max(0.1, fo))
            : Math.Min(res.SolutionGorScfStb, glr / Math.Max(0.1, fo));
        double qL = Math.Max(0.1, qLiquidBpd);

        const int segs = 24;
        double dh = dTotal / segs;
        double p = Math.Max(14.7, wellheadPressurePsi);
        double hydroTotal = 0, fricTotal = 0, accTotal = 0;
        double rhoSum = 0, hlSum = 0;
        double prevVm = 0;

        var profile = new List<DepthPressurePoint>(segs + 1);

        // Surface node state at z = 0
        double zSurf = PvtEngine.DranchukAbuKassemZ(p, 85.0, res.GasSpecificGravity);
        double zbSurf = PvtEngine.DranchukAbuKassemZ(Math.Max(14.7, pbActivePsi), 85.0, res.GasSpecificGravity);
        double bScaleSurf = p < pbActivePsi
            ? Math.Clamp(Math.Pow((zSurf * pbActivePsi) / Math.Max(14.7, p * zbSurf), 1.0 / 3.0), 0.8, 3.6)
            : 0.0;

        if (well.VlpMethod == VlpCorrelationKind.BeggsBrill)
        {
            var s0 = EvaluateBeggsBrillSegment(p, 85.0, dFt, thetaRad, qL, glr, pbActivePsi, res, well.WaterSpecificGravity);
            profile.Add(new DepthPressurePoint(0.0, p, 0.0, 0.0, bScaleSurf, s0.FlowRegime, s0.LiquidHoldup, s0.GasVoidFraction));
        }
        else
        {
            profile.Add(new DepthPressurePoint(0.0, p, 0.0, 0.0, bScaleSurf, p < pbActivePsi ? "Two-Phase" : "1-Phase Liquid", p < pbActivePsi ? 0.55 : 1.0, p < pbActivePsi ? 0.45 : 0.0));
        }

        for (int i = 1; i <= segs; i++)
        {
            double fracDepth = (i - 0.5) / segs;
            double tempF = 85.0 + (res.ReservoirTempF - 85.0) * fracDepth;

            double dpElevSeg, dpFricSeg, dpAccSeg, segRho, holdup, gasVoid;
            string segRegime;

            if (well.VlpMethod == VlpCorrelationKind.BeggsBrill)
            {
                var s1 = EvaluateBeggsBrillSegment(p, tempF, dFt, thetaRad, qL, glr, pbActivePsi, res, well.WaterSpecificGravity);
                double pMid = p + 0.5 * (s1.DpDzElev + s1.DpDzFric + s1.DpDzAcc) * dh;
                var sMid = EvaluateBeggsBrillSegment(pMid, tempF, dFt, thetaRad, qL, glr, pbActivePsi, res, well.WaterSpecificGravity);

                dpElevSeg = sMid.DpDzElev * dh;
                dpFricSeg = sMid.DpDzFric * dh;
                dpAccSeg = sMid.DpDzAcc * dh;
                segRho = sMid.MixtureDensityLbFt3;
                holdup = sMid.LiquidHoldup;
                gasVoid = sMid.GasVoidFraction;
                segRegime = sMid.FlowRegime;
            }
            else
            {
                double rs = PvtEngine.StandingRsScfStb(p, pbActivePsi, rsbTubing, res.GasSpecificGravity, res.ApiGravity, tempF);
                double bo = PvtEngine.StandingBoRbStb(rs, res.GasSpecificGravity, gammaO, tempF);
                double z = PvtEngine.DranchukAbuKassemZ(p, tempF, res.GasSpecificGravity);
                double bg = PvtEngine.BgFt3Scf(z, tempF, p);

                double rhoO = PvtEngine.OilDensityLbFt3(gammaO, res.GasSpecificGravity, rs, bo);
                double rhoL = fo * rhoO + wcFrac * (62.4 * well.WaterSpecificGravity);
                double rhoG = PvtEngine.GasDensityLbFt3(p, tempF, res.GasSpecificGravity, z);

                double massM = 350.376 * (fo * gammaO + wcFrac * well.WaterSpecificGravity) + 0.0763 * res.GasSpecificGravity * glr;
                double volLiq = 5.614 * (fo * bo + wcFrac * 1.02);
                double volGas = bg * Math.Max(0.0, glr - fo * rs);
                double volTotal = Math.Max(0.1, volLiq + volGas);
                double rhoNoSlip = massM / volTotal;

                double areaFt2 = Math.PI * dFt * dFt / 4.0;
                double vsl = (qL * volLiq / 86400.0) / areaFt2;
                double vsg = (qL * volGas / 86400.0) / areaFt2;
                double vm = vsl + vsg;
                double lambdaL = Math.Clamp(volLiq / volTotal, 0.04, 1.0);

                if (well.VlpMethod == VlpCorrelationKind.PoettmannCarpenter)
                {
                    double dvRho = 1.4737e-5 * massM * qL / dFt;
                    double fPc = Math.Clamp(0.004 + 1.8 / Math.Pow(Math.Max(1.0, dvRho), 1.35), 0.004, 0.22);
                    double kParam = 3.3567e-6 * qL * qL * massM * massM * fPc / Math.Pow(dFt, 5);
                    dpElevSeg = (rhoNoSlip * sinTheta / 144.0) * dh;
                    dpFricSeg = (kParam / (144.0 * Math.Max(1.0, rhoNoSlip))) * dh;
                    dpAccSeg = 0.0;
                    holdup = lambdaL;
                    segRho = rhoNoSlip;
                    segRegime = volGas > 1e-3 ? "Homogeneous No-Slip" : "1-Phase Liquid";
                }
                else if (well.VlpMethod == VlpCorrelationKind.GilbertChart)
                {
                    holdup = Math.Clamp(lambdaL + 0.13 * (1.0 - lambdaL) * Math.Exp(-vsl / 0.75), lambdaL, 1.0);
                    double rhoSlip = holdup * rhoL + (1.0 - holdup) * rhoG;
                    double dInNorm = 1.995 / dIn;
                    double fGilb = 0.011 + 0.005 * Math.Pow(qL / 600.0, 0.35);
                    dpElevSeg = (rhoSlip * sinTheta / 144.0) * dh;
                    dpFricSeg = (fGilb * rhoNoSlip * vm * vm / (144.0 * 2.0 * Gravity * dFt)) * Math.Pow(dInNorm, 0.4) * dh;
                    dpAccSeg = i > 1 ? Math.Max(0.0, (rhoNoSlip * vm * (vm - prevVm)) / (144.0 * Gravity)) : 0.0;
                    segRho = rhoSlip;
                    segRegime = volGas > 1e-3 ? "Gilbert 2-Phase" : "1-Phase Liquid";
                }
                else // Ros (PE18 Eq. 16-20)
                {
                    double vSlip = 0.65 * Math.Pow(Math.Max(0.5, (rhoL - rhoG) / 62.4), 0.25);
                    double hlRos = 0.5 * (1.0 - vm / Math.Max(0.1, vm + vSlip) + Math.Sqrt(Math.Pow(1.0 - vm / Math.Max(0.1, vm + vSlip), 2) + 4.0 * vsl / Math.Max(0.1, vm + vSlip)));
                    holdup = Math.Clamp(Math.Max(lambdaL, hlRos), 0.08, 1.0);
                    double rhoRos = holdup * rhoL + (1.0 - holdup) * rhoG;
                    double reM = Math.Max(400.0, rhoNoSlip * vm * dFt / 2.2e-4);
                    double fRos = 0.016 + 0.18 / Math.Pow(reM, 0.23);
                    dpElevSeg = (rhoRos * sinTheta / 144.0) * dh;
                    dpFricSeg = (fRos * rhoNoSlip * vm * vm / (144.0 * 2.0 * Gravity * dFt)) * dh;
                    dpAccSeg = i > 1 ? Math.Max(0.0, (rhoNoSlip * vm * (vm - prevVm)) / (144.0 * Gravity)) : 0.0;
                    segRho = rhoRos;
                    segRegime = volGas > 1e-3 ? "Ros Slip 2-Phase" : "1-Phase Liquid";
                }
                gasVoid = volGas > 1e-3 ? Math.Clamp(1.0 - holdup, 0.0, 1.0) : 0.0;
                prevVm = vm;
            }

            p += dpElevSeg + dpFricSeg + dpAccSeg;
            hydroTotal += dpElevSeg;
            fricTotal += dpFricSeg;
            accTotal += dpAccSeg;
            rhoSum += segRho;
            hlSum += holdup;

            double zNode = PvtEngine.DranchukAbuKassemZ(p, tempF, res.GasSpecificGravity);
            double zbNode = PvtEngine.DranchukAbuKassemZ(pbActivePsi, tempF, res.GasSpecificGravity);
            double bScale = p < pbActivePsi
                ? Math.Clamp(Math.Pow((zNode * pbActivePsi) / Math.Max(14.7, p * zbNode), 1.0 / 3.0), 0.8, 3.6)
                : 0.0;

            profile.Add(new DepthPressurePoint(i * dh, p, hydroTotal, fricTotal, bScale, segRegime, holdup, gasVoid));
        }

        return (p, hydroTotal, fricTotal, accTotal, rhoSum / segs, hlSum / segs, profile);
    }

    public static (VlpResult Vlp, NodalResult Nodal, FlowlineManifoldResult Flowline) SolveNodalAndVlp(
        SimulationInputs inputs,
        PvtResult pvt,
        IprResult ipr)
    {
        var res = inputs.Reservoir;
        var well = inputs.Wellbore;
        var mid = inputs.Midstream;
        double wcFrac = Math.Clamp(res.WaterCutPct / 100.0, 0.0, 0.95);
        double fo = Math.Max(0.05, 1.0 - wcFrac);
        double sepP = Math.Max(14.7, mid.HpSeparatorPsia);
        double upstreamWhTempEst = Math.Clamp(res.ReservoirTempF * 0.56 + 30.0, 75.0, res.ReservoirTempF);

        double EvalSystemPwfRequired(double qoStbd, out double pwhOut, out double pdscOut, out double dpChokeOut, out double jtCoolOut, out double critRatioOut, out bool isCritOut, out FlowlineManifoldResult flOut)
        {
            double qLiq = qoStbd / fo;
            if (well.FixedWellheadPressurePsi.HasValue)
            {
                pwhOut = well.FixedWellheadPressurePsi.Value;
                flOut = ComputeHorizontalFlowline(mid, res, qLiq, well.GlrScfStb, sepP);
                pdscOut = flOut.ManifoldPressurePsia;
                dpChokeOut = Math.Max(0.0, pwhOut - pdscOut);
                critRatioOut = pdscOut / Math.Max(14.7, pwhOut);
                isCritOut = critRatioOut <= 0.55;
                jtCoolOut = dpChokeOut > 0.5
                    ? Math.Max(0.0, PvtEngine.ComputeChokeJouleThomsonDropF(res, pwhOut, pdscOut, upstreamWhTempEst, well.GlrScfStb))
                    : 0.0;
            }
            else
            {
                flOut = ComputeHorizontalFlowline(mid, res, qLiq, well.GlrScfStb, sepP);
                pdscOut = flOut.ManifoldPressurePsia;
                (pwhOut, dpChokeOut, critRatioOut, isCritOut, jtCoolOut) =
                    ComputeChokeUpstreamPressure(pdscOut, qLiq, well.GlrScfStb, inputs.Choke, res, upstreamWhTempEst);
            }

            var trav = TraverseVerticalTubing(well, res, pwhOut, qLiq, pvt.ActivePbPsi);
            return trav.PwfPsi;
        }

        // Build VLP curve across [0 .. Qomax*1.02] (if shut in, plot tight 1% curve for reference)
        double qMax = Math.Max(200.0, ipr.QomaxStbd);
        int pts = 25;
        var vlpCurve = new List<CurvePoint>(pts + 1);
        double curveOpenOverride = (!well.FixedWellheadPressurePsi.HasValue && inputs.Choke.OpeningPct <= 0.5) ? 1.0 : -1.0;
        for (int i = 0; i <= pts; i++)
        {
            double q = Math.Max(10.0, qMax * 1.02 * i / pts);
            double qLiqC = q / fo;
            double pwhC;
            if (well.FixedWellheadPressurePsi.HasValue)
            {
                pwhC = well.FixedWellheadPressurePsi.Value;
            }
            else
            {
                var flC = ComputeHorizontalFlowline(mid, res, qLiqC, well.GlrScfStb, sepP);
                (pwhC, _, _, _, _) = ComputeChokeUpstreamPressure(flC.ManifoldPressurePsia, qLiqC, well.GlrScfStb, inputs.Choke, res, upstreamWhTempEst, curveOpenOverride);
            }
            double pwfReq = TraverseVerticalTubing(well, res, pwhC, qLiqC, pvt.ActivePbPsi).PwfPsi;
            vlpCurve.Add(new CurvePoint(q, pwfReq));
        }

        double qOp, pwfOp, pwhOp, pdscOp, dpChokeOp, jtCoolOp, critRatioOp;
        bool isCritOp;
        FlowlineManifoldResult flOp;

        if (well.TargetPwfPsiOverride.HasValue)
        {
            // Direct Bottomhole Pwf Drawdown Study [0..Pr]: crosses Pb smoothly down to AOF
            double pTopIpr = ipr.PresentCurve.Count > 0 ? ipr.PresentCurve[0].Pressure : res.ReservoirPressurePsi;
            pwfOp = Math.Clamp(well.TargetPwfPsiOverride.Value, 0.0, Math.Max(res.ReservoirPressurePsi, pTopIpr));
            qOp = pwfOp >= res.ReservoirPressurePsi - 0.05 ? 0.0 : Math.Max(0.0, IprEngine.InterpolateRateForPwf(ipr, pwfOp));
            double qLiqTmp = qOp / fo;
            flOp = ComputeHorizontalFlowline(mid, res, qLiqTmp, well.GlrScfStb, sepP);
            pdscOp = flOp.ManifoldPressurePsia;

            var natTrav = TraverseVerticalTubing(well, res, pdscOp, qLiqTmp, pvt.ActivePbPsi);
            if (qOp <= 0.5)
            {
                double sgOilSt = 141.5 / (131.5 + Math.Max(10.0, res.ApiGravity));
                double rhoSt = (1.0 - wcFrac) * sgOilSt * 62.4 + wcFrac * well.WaterSpecificGravity * 62.4;
                double tvdSt = well.TubingDepthFt * Math.Sin(Math.Clamp(well.DeviationDeg, 10.0, 90.0) * Math.PI / 180.0);
                pwhOp = Math.Clamp(res.ReservoirPressurePsi - (rhoSt / 144.0) * tvdSt, Math.Max(14.7, sepP), res.ReservoirPressurePsi);
                dpChokeOp = Math.Max(0.0, pwhOp - pdscOp);
                critRatioOp = pdscOp / Math.Max(14.7, pwhOp);
                isCritOp = false;
                jtCoolOp = 0.0;
            }
            else if (pwfOp > natTrav.PwfPsi)
            {
                double excessBackp = pwfOp - natTrav.PwfPsi;
                pwhOp = pdscOp + excessBackp * 0.85;
                dpChokeOp = Math.Max(0.0, pwhOp - pdscOp);
                critRatioOp = pdscOp / Math.Max(14.7, pwhOp);
                isCritOp = critRatioOp <= 0.55;
                jtCoolOp = Math.Max(0.0, PvtEngine.ComputeChokeJouleThomsonDropF(res, pwhOp, pdscOp, upstreamWhTempEst, well.GlrScfStb));
            }
            else
            {
                pwhOp = Math.Max(14.7, Math.Min(pdscOp, Math.Max(14.7, pwfOp * 0.25)));
                dpChokeOp = 0.0;
                critRatioOp = 1.0;
                isCritOp = false;
                jtCoolOp = 0.0;
            }
        }
        else if (!well.FixedWellheadPressurePsi.HasValue && inputs.Choke.OpeningPct <= 0.5)
        {
            // True Choke Shut-In (OpeningPct == 0): zero throughput, static Pwf = Pr, static wellhead <= Pr
            qOp = 0.0;
            pwfOp = res.ReservoirPressurePsi;
            double sgOilSt = 141.5 / (131.5 + Math.Max(10.0, res.ApiGravity));
            double rhoSt = (1.0 - wcFrac) * sgOilSt * 62.4 + wcFrac * well.WaterSpecificGravity * 62.4;
            double tvdSt = well.TubingDepthFt * Math.Sin(Math.Clamp(well.DeviationDeg, 10.0, 90.0) * Math.PI / 180.0);
            pwhOp = Math.Clamp(res.ReservoirPressurePsi - (rhoSt / 144.0) * tvdSt, Math.Max(14.7, sepP), res.ReservoirPressurePsi);
            flOp = ComputeHorizontalFlowline(mid, res, 0.0, well.GlrScfStb, sepP);
            pdscOp = flOp.ManifoldPressurePsia;
            dpChokeOp = Math.Max(0.0, pwhOp - pdscOp);
            critRatioOp = pdscOp / Math.Max(14.7, pwhOp);
            isCritOp = dpChokeOp > 5.0;
            jtCoolOp = 0.0;
        }
        else
        {
            // Coupled IPR(q) == VLP(q) with stable right-to-left bracket scan + Brent/bisection refinement
            double EvalDiff(double q)
                => IprEngine.InterpolatePwfForRate(ipr, q) - EvalSystemPwfRequired(q, out _, out _, out _, out _, out _, out _, out _);

            const int scanSamples = 24;
            double bracketLo = 0.0, bracketHi = qMax;
            bool foundBracket = false;
            double prevQ = qMax;
            double prevF = EvalDiff(prevQ);

            if (prevF >= 0.0)
            {
                qOp = qMax * 0.99;
                foundBracket = true;
                bracketLo = qOp;
                bracketHi = qOp;
            }
            else
            {
                for (int k = scanSamples - 1; k >= 0; k--)
                {
                    double qSample = qMax * k / scanSamples;
                    double fSample = EvalDiff(qSample);
                    if (fSample >= 0.0)
                    {
                        bracketLo = qSample;
                        bracketHi = prevQ;
                        foundBracket = true;
                        break;
                    }
                    prevQ = qSample;
                    prevF = fSample;
                }

                if (!foundBracket)
                {
                    qOp = 0.0;
                }
                else
                {
                    double lo = bracketLo, hi = bracketHi;
                    for (int iter = 0; iter < 38; iter++)
                    {
                        double midQ = 0.5 * (lo + hi);
                        double fMid = EvalDiff(midQ);
                        if (fMid > 0.0) lo = midQ;
                        else hi = midQ;
                    }
                    qOp = 0.5 * (lo + hi);
                }
            }

            pwfOp = qOp <= 0.05
                ? res.ReservoirPressurePsi
                : EvalSystemPwfRequired(qOp, out _, out _, out _, out _, out _, out _, out _);
            EvalSystemPwfRequired(qOp, out pwhOp, out pdscOp, out dpChokeOp, out jtCoolOp, out critRatioOp, out isCritOp, out flOp);
        }

        double qLiqOp = qOp / fo;
        var finalTrav = TraverseVerticalTubing(well, res, pwhOp, qLiqOp, pvt.ActivePbPsi);
        double qWatOp = qLiqOp - qOp;
        double qGasMscfd = qLiqOp * well.GlrScfStb / 1000.0;
        var vlp = new VlpResult(
            well.VlpMethod,
            pwhOp,
            finalTrav.PwfPsi,
            finalTrav.HydroPsi,
            finalTrav.FricPsi,
            finalTrav.AccPsi,
            finalTrav.AvgRhoM,
            finalTrav.AvgHoldup,
            vlpCurve,
            finalTrav.Profile);

        // Hydrodynamic Multiphase Flow Regime & Taylor Slugging Telemetry
        double pb = Math.Max(14.7, pvt.ActivePbPsi);
        string flowRegime;
        double voidFrac, slugIntensity, slugFreqHz;
        if (qOp <= 0.5)
        {
            flowRegime = "Shut-In (Static Column)";
            voidFrac = 0.0;
            slugIntensity = 0.0;
            slugFreqHz = 0.0;
        }
        else if (pwfOp >= pb && pwhOp >= pb)
        {
            flowRegime = "1-Phase Darcy Liquid";
            voidFrac = 0.0;
            slugIntensity = 0.0;
            slugFreqHz = 0.0;
        }
        else if (pwfOp >= pb)
        {
            double upperFlashFrac = Math.Clamp((pb - pwhOp) / Math.Max(80.0, pwfOp - pwhOp), 0.0, 1.0);
            double rawVoid = Math.Clamp(1.0 - finalTrav.AvgHoldup, 0.0, 0.45) * upperFlashFrac;
            voidFrac = rawVoid;
            flowRegime = voidFrac > 0.14 ? "Upper-Tubing Bubbly Flash" : "1-Phase Sandface / Trace Top Gas";
            slugIntensity = Math.Clamp((voidFrac - 0.10) * 0.85, 0.0, 0.25);
            slugFreqHz = slugIntensity > 0.02 ? Math.Clamp(0.45 + rawVoid * 1.4, 0.4, 1.1) : 0.0;
        }
        else
        {
            double pbDrawdown = Math.Clamp((pb - pwfOp) / Math.Max(100.0, pb), 0.0, 1.0);
            double rawVoid = Math.Clamp(1.0 - finalTrav.AvgHoldup, 0.0, 0.94);
            voidFrac = Math.Clamp(Math.Max(rawVoid, 0.08 + 0.80 * Math.Pow(pbDrawdown, 0.65)), 0.06, 0.94);
            if (voidFrac < 0.23)
            {
                flowRegime = "Bubbly Nucleation Flow";
                slugIntensity = Math.Clamp(0.08 + ((voidFrac - 0.06) / 0.17) * 0.44, 0.05, 0.52);
            }
            else if (voidFrac <= 0.74)
            {
                flowRegime = "Hydrodynamic Taylor Slug Flow";
                double u = (voidFrac - 0.23) / 0.51;
                slugIntensity = Math.Clamp(0.54 + 0.46 * Math.Sin(u * Math.PI), 0.54, 1.0);
            }
            else
            {
                flowRegime = "Churn / Froth-Annular Flow";
                slugIntensity = Math.Clamp(0.54 - (voidFrac - 0.74) * 0.65, 0.38, 0.54);
            }
            double rateNorm = Math.Clamp(qLiqOp / Math.Max(200.0, ipr.QomaxStbd), 0.05, 1.2);
            slugFreqHz = Math.Clamp(0.55 + rateNorm * 1.55 + voidFrac * 0.50, 0.55, 2.55);
        }

        // PE7 Table 1 Nodal Pressure Loss Decomposition (Delta P1 to Delta P9)
        double dp7 = Math.Max(0.0, res.ReservoirPressurePsi - pwfOp);
        double skinFrac = res.SkinFactor > 0 ? Math.Clamp(res.SkinFactor / (7.5 + res.SkinFactor), 0.0, 0.55) : 0.0;
        double dp2 = dp7 * skinFrac;
        double dp1 = dp7 - dp2;
        double dp8 = Math.Max(0.0, pwfOp - pwhOp);
        double dp3 = dp8 * 0.025;
        double dp4 = dp8 * 0.035;
        double dp5 = dpChokeOp;
        double dp6 = flOp.FlowlineDeltaPPsi;
        double dp9 = Math.Max(0.0, pwhOp - sepP);

        string diag = qOp <= 0.5 ? "Well Shut In — Static Liquid Column Held Against Closed Choke"
            : well.TargetPwfPsiOverride.HasValue ? $"Drawdown Study Mode (Pwf = {pwfOp:F0} psia — {flowRegime})"
            : inputs.Choke.OpeningPct < 20.0 ? "Surface Choke Throttled (Choke-Controlled)"
            : dp2 > dp1 * 0.45 ? "High Near-Wellbore Skin Damage (Stimulation Candidate)"
            : dp8 > dp7 && dp8 > dp9 ? "Vertical Tubing Lift Dominated (Tubing / GLR Optimization)"
            : dp9 > dp8 ? "Surface Choke & Flowline Backpressure Dominated"
            : "Balanced Natural Flow Operating Point";

        double whTempF = qOp <= 0.5
            ? Math.Max(60.0, mid.HpSeparatorTempF)
            : Math.Max(32.0, upstreamWhTempEst - jtCoolOp);

        var nodal = new NodalResult(
            pwfOp,
            qOp,
            qWatOp,
            qLiqOp,
            qGasMscfd,
            pwhOp,
            pdscOp,
            sepP,
            jtCoolOp,
            whTempF,
            critRatioOp,
            isCritOp,
            dp1, dp2, dp3, dp4, dp5, dp6, dp7, dp8, dp9,
            diag,
            flowRegime,
            voidFrac,
            slugIntensity,
            slugFreqHz);

        return (vlp, nodal, flOp);
    }

    public static double GilbertWorkingChartEstimatePwf(double dIn, double qLiquidBpd, double glrScfStb, double depthFt, double thpPsi)
    {
        var w = new WellboreInputs
        {
            TubingDepthFt = depthFt,
            TubingIdIn = dIn,
            TubingOdIn = dIn < 2.2 ? 2.375 : 2.875,
            GlrScfStb = glrScfStb,
            VlpMethod = VlpCorrelationKind.GilbertChart,
            FixedWellheadPressurePsi = thpPsi
        };
        var r = new ReservoirInputs { ApiGravity = 26.0, GasSpecificGravity = 0.72, ReservoirTempF = 165.0, BubblePointPressurePsi = 2500.0, SolutionGorScfStb = 650.0, WaterCutPct = 0.0 };
        return TraverseVerticalTubing(w, r, thpPsi, qLiquidBpd, 2500.0).PwfPsi;
    }

    public static double GilbertWorkingChartSolveThp(double dIn, double qLiquidBpd, double glrScfStb, double depthFt, double targetPwfPsi)
    {
        double lo = 14.7, hi = targetPwfPsi;
        for (int i = 0; i < 32; i++)
        {
            double mid = 0.5 * (lo + hi);
            double est = GilbertWorkingChartEstimatePwf(dIn, qLiquidBpd, glrScfStb, depthFt, mid);
            if (est < targetPwfPsi) lo = mid;
            else hi = mid;
        }
        return 0.5 * (lo + hi);
    }
}
