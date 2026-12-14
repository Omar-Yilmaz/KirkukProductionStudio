using KirkukProductionStudio.Core.Models;

namespace KirkukProductionStudio.Core.Physics;

public static class PvtEngine
{
    public static double ApiToSpecificGravity(double api) => 141.5 / (Math.Max(5.0, api) + 131.5);

    public static double StandingBubblePointPsi(double rsScfStb, double gammaG, double api, double tempF)
    {
        double gg = Math.Max(0.5, gammaG);
        double rs = Math.Max(1.0, rsScfStb);
        double a = 0.00091 * tempF - 0.0125 * api;
        double pb = 18.2 * (Math.Pow(rs / gg, 0.83) * Math.Pow(10.0, a) - 1.4);
        return Math.Max(14.7, pb);
    }

    public static double StandingRsScfStb(double pPsia, double pbPsia, double rsbScfStb, double gammaG, double api, double tempF)
    {
        if (pPsia >= pbPsia) return rsbScfStb;
        double gg = Math.Max(0.5, gammaG);
        double x = 0.0125 * api - 0.00091 * tempF;
        double inner = (Math.Max(14.7, pPsia) / 18.2 + 1.4) * Math.Pow(10.0, x);
        double rs = gg * Math.Pow(Math.Max(0.0, inner), 1.2048);
        return Math.Clamp(rs, 0.0, rsbScfStb);
    }

    public static double StandingBoRbStb(double rsScfStb, double gammaG, double gammaO, double tempF)
    {
        double term = rsScfStb * Math.Sqrt(Math.Max(0.5, gammaG) / Math.Max(0.5, gammaO)) + 1.25 * tempF;
        return 0.9759 + 0.00012 * Math.Pow(Math.Max(0.0, term), 1.2);
    }

    public static double VasquezBeggsCoPerPsi(double pPsia, double rsb, double api, double gammaG, double tempF)
    {
        double num = -1433.0 + 5.0 * rsb + 17.2 * tempF - 1180.0 * gammaG + 12.61 * api;
        double co = num / (Math.Max(100.0, pPsia) * 1e5);
        return Math.Clamp(co, 3e-6, 4e-5);
    }

    public static double BeggsRobinsonDeadOilViscosityCp(double api, double tempF)
    {
        double t = Math.Max(60.0, tempF);
        double z = 3.0324 - 0.02023 * api;
        double y = Math.Pow(10.0, z);
        double x = y * Math.Pow(t, -1.163);
        return Math.Max(0.2, Math.Pow(10.0, x) - 1.0);
    }

    public static double OilViscosityCp(double pPsia, double pbPsia, double rsAtP, double rsb, double api, double tempF)
    {
        double muOd = BeggsRobinsonDeadOilViscosityCp(api, tempF);
        double rsUsed = pPsia >= pbPsia ? rsb : rsAtP;
        double a = 10.715 * Math.Pow(rsUsed + 100.0, -0.515);
        double b = 5.44 * Math.Pow(rsUsed + 150.0, -0.338);
        double muSaturated = Math.Max(0.15, a * Math.Pow(muOd, b));
        if (pPsia <= pbPsia) return muSaturated;

        double expA = -3.9e-5 * pPsia - 5.0;
        double m = 2.6 * Math.Pow(pPsia, 1.187) * Math.Pow(10.0, expA);
        return Math.Max(0.15, muSaturated * Math.Pow(pPsia / Math.Max(14.7, pbPsia), m));
    }

    public static (double PpcPsia, double TpcRankine) SuttonPseudoCritical(double gammaG)
    {
        double g = Math.Clamp(gammaG, 0.55, 1.6);
        double ppc = 756.8 - 131.0 * g - 3.6 * g * g;
        double tpc = 169.2 + 349.5 * g - 74.0 * g * g;
        return (ppc, tpc);
    }

    /// <summary>
    /// Dranchuk-Abu-Kassem (1975) Standing-Katz EOS Z-factor (Tarek Ahmad 3E Eq. 2-40 / 2-41).
    /// </summary>
    public static double DranchukAbuKassemZ(double pPsia, double tempF, double gammaG)
    {
        var (ppc, tpc) = SuttonPseudoCritical(gammaG);
        double ppr = Math.Clamp(pPsia / ppc, 0.01, 15.0);
        double tpr = Math.Clamp((tempF + 459.67) / tpc, 1.02, 3.5);

        const double a1 = 0.3265, a2 = -1.0700, a3 = -0.5339, a4 = 0.01569, a5 = -0.05165;
        const double a6 = 0.5475, a7 = -0.7361, a8 = 0.1844, a9 = 0.1056, a10 = 0.6134, a11 = 0.7210;

        double r1 = a1 + a2 / tpr + a3 / Math.Pow(tpr, 3) + a4 / Math.Pow(tpr, 4) + a5 / Math.Pow(tpr, 5);
        double r2 = 0.27 * ppr / tpr;
        double r3 = a6 + a7 / tpr + a8 / (tpr * tpr);
        double r4 = a9 * (a7 / tpr + a8 / (tpr * tpr));
        double r5 = a10 / Math.Pow(tpr, 3);

        double rho = Math.Clamp(r2, 1e-4, 2.2);
        for (int i = 0; i < 25; i++)
        {
            double rho2 = rho * rho;
            double expTerm = Math.Exp(-a11 * rho2);
            double f = (r1 * rho - r2 / rho + r3 * rho2 - r4 * Math.Pow(rho, 5) + r5 * (1.0 + a11 * rho2) * rho2 * expTerm + 1.0);
            double df = r1 + r2 / rho2 + 2.0 * r3 * rho - 5.0 * r4 * Math.Pow(rho, 4)
                        + r5 * rho * expTerm * (2.0 + 2.0 * a11 * rho2 - 2.0 * a11 * a11 * Math.Pow(rho, 4));
            if (Math.Abs(df) < 1e-9) break;
            double next = Math.Clamp(rho - f / df, 1e-5, 2.5);
            if (Math.Abs(next - rho) < 1e-10)
            {
                rho = next;
                break;
            }
            rho = next;
        }

        double z = 0.27 * ppr / (rho * tpr);
        return Math.Clamp(z, 0.25, 1.8);
    }

    public static double BgFt3Scf(double z, double tempF, double pPsia)
        => 0.02827 * z * (tempF + 459.67) / Math.Max(14.7, pPsia);

    public static double GasDensityLbFt3(double pPsia, double tempF, double gammaG, double z)
        => (pPsia * (gammaG * 28.97)) / (10.7316 * Math.Max(0.2, z) * (tempF + 459.67));

    public static double OilDensityLbFt3(double gammaO, double gammaG, double rsScfStb, double boRbStb)
        => (62.4 * gammaO + 0.0136 * rsScfStb * gammaG) / Math.Max(0.95, boRbStb);

    /// <summary>
    /// Lee-Gonzalez-Eakin (1966) real-gas viscosity in cp (Tarek Ahmad 3E Eq. 2-67..2-70).
    /// </summary>
    public static double GasViscosityCp(double pPsia, double tempF, double gammaG, double z)
    {
        double tR = Math.Max(460.0, tempF + 459.67);
        double mg = Math.Clamp(gammaG, 0.5, 1.6) * 28.97;
        double rhoG = GasDensityLbFt3(Math.Max(14.7, pPsia), tempF, gammaG, z) / 62.428; // g/cm^3
        double k = ((9.379 + 0.01607 * mg) * Math.Pow(tR, 1.5)) / (209.2 + 19.26 * mg + tR);
        double x = 3.448 + 986.4 / tR + 0.01009 * mg;
        double y = 2.447 - 0.2224 * x;
        double muG = 1e-4 * k * Math.Exp(x * Math.Pow(Math.Max(1e-5, rhoG), y));
        return Math.Clamp(muG, 0.008, 0.18);
    }

    public static double WaterViscosityCp(double tempF)
    {
        double t = Math.Clamp(tempF, 40.0, 320.0);
        return Math.Clamp(1.0 / (0.55 + 0.011 * (t - 40.0)), 0.18, 1.6);
    }

    public static double SurfaceTensionDyneCm(double pPsia, double api, double tempF, double waterCutFrac)
    {
        // Baker-Swerdloff dead-oil surface tension reduced with dissolved gas pressure + water blend
        double sigma68 = Math.Clamp(39.0 - 0.2571 * Math.Clamp(api, 10.0, 60.0), 16.0, 38.0);
        double sigma100 = Math.Clamp(37.5 - 0.2571 * Math.Clamp(api, 10.0, 60.0), 14.0, 36.0);
        double sigmaDead = sigma68 + (sigma100 - sigma68) * ((tempF - 68.0) / 32.0);
        double sigmaOil = Math.Clamp(sigmaDead * Math.Exp(-0.00028 * Math.Max(0.0, pPsia - 14.7)), 3.0, 38.0);
        double sigmaWater = Math.Clamp(72.0 - 0.095 * (tempF - 60.0) - 0.006 * Math.Max(0.0, pPsia - 14.7), 22.0, 74.0);
        double fw = Math.Clamp(waterCutFrac, 0.0, 1.0);
        return (1.0 - fw) * sigmaOil + fw * sigmaWater;
    }

    /// <summary>
    /// Real-gas Joule-Thomson coefficient mu_JT = (R * T^2 / (Mg * cp_g * P)) * (dZ/dT)_P [F/psi]
    /// using Dranchuk-Abu-Kassem Z-factor temperature derivative.
    /// </summary>
    public static double RealGasJouleThomsonCoeffFPerPsi(double pPsia, double tempF, double gammaG)
    {
        double p = Math.Max(14.7, pPsia);
        double tR = Math.Max(460.0, tempF + 459.67);
        double mg = Math.Clamp(gammaG, 0.55, 1.6) * 28.97;
        const double dT = 0.5;
        double zPlus = DranchukAbuKassemZ(p, tempF + dT, gammaG);
        double zMinus = DranchukAbuKassemZ(p, tempF - dT, gammaG);
        double dzdT = (zPlus - zMinus) / (2.0 * dT);

        // Ideal hydrocarbon gas cp_g (~0.50..0.64 Btu/lbm-R) correlated softly with gammaG and T
        double cpGas = Math.Clamp(0.46 + 0.06 * gammaG + 0.00025 * (tempF - 60.0), 0.45, 0.72);
        const double rBtu = 1.98588; // Btu/(lbmol*R)
        return (rBtu * tR * tR / (mg * cpGas * p)) * dzdT;
    }

    /// <summary>
    /// Integrates Black-Oil multiphase isenthalpic Joule-Thomson temperature drop across a choke (P1 -> P2).
    /// </summary>
    public static double ComputeChokeJouleThomsonDropF(
        ReservoirInputs res,
        double pUpstreamPsia,
        double pDownstreamPsia,
        double tempUpstreamF,
        double glrScfStb)
    {
        double p1 = Math.Max(14.7, pUpstreamPsia);
        double p2 = Math.Max(14.7, Math.Min(p1, pDownstreamPsia));
        double dp = p1 - p2;
        if (dp <= 0.5) return 0.0;

        double wcFrac = Math.Clamp(res.WaterCutPct / 100.0, 0.0, 0.98);
        double fo = 1.0 - wcFrac;
        double gammaO = ApiToSpecificGravity(res.ApiGravity);
        double mLiqPerStb = 350.376 * (fo * gammaO + wcFrac * 1.05);
        double cpLiq = fo * 0.48 + wcFrac * 1.0;

        const int steps = 6;
        double stepDp = dp / steps;
        double currT = tempUpstreamF;
        double totalDeltaT = 0.0;

        for (int i = 0; i < steps; i++)
        {
            double pMid = p1 - (i + 0.5) * stepDp;
            double rs = StandingRsScfStb(pMid, Math.Max(14.7, res.BubblePointPressurePsi), Math.Max(10.0, res.SolutionGorScfStb), res.GasSpecificGravity, res.ApiGravity, currT);
            double freeGlr = Math.Max(0.0, glrScfStb - fo * rs);
            double mGasPerStb = 0.0763 * res.GasSpecificGravity * freeGlr;
            double cpGas = Math.Clamp(0.46 + 0.06 * res.GasSpecificGravity + 0.00025 * (currT - 60.0), 0.45, 0.72);

            double muJtGas = RealGasJouleThomsonCoeffFPerPsi(pMid, currT, res.GasSpecificGravity);
            // Incompressible liquid has mild viscous heating (-0.002 F/psi)
            const double muJtLiq = -0.0020;

            double heatCapGas = mGasPerStb * cpGas;
            double heatCapLiq = mLiqPerStb * cpLiq;
            double muJtMix = (heatCapGas * muJtGas + heatCapLiq * muJtLiq) / Math.Max(1.0, heatCapGas + heatCapLiq);

            double dT = muJtMix * stepDp;
            totalDeltaT += dT;
            currT = Math.Max(32.0, currT - dT);
        }

        return Math.Clamp(totalDeltaT, -3.0, 85.0);
    }

    public static PvtResult Compute(ReservoirInputs res, double sandfacePwfPsi, double wellheadPressurePsi, double wellheadTempF)
    {
        double gammaO = ApiToSpecificGravity(res.ApiGravity);
        double standingPb = StandingBubblePointPsi(res.SolutionGorScfStb, res.GasSpecificGravity, res.ApiGravity, res.ReservoirTempF);
        double activePb = Math.Max(14.7, res.BubblePointPressurePsi);
        double rsb = Math.Max(10.0, res.SolutionGorScfStb);
        double bob = StandingBoRbStb(rsb, res.GasSpecificGravity, gammaO, res.ReservoirTempF);

        double evalP(double p, out double rs, out double bo, out double muo, out double z, out double bg, out double rhoO, out double rhoG, out double co)
        {
            p = Math.Max(14.7, p);
            rs = StandingRsScfStb(p, activePb, rsb, res.GasSpecificGravity, res.ApiGravity, res.ReservoirTempF);
            co = VasquezBeggsCoPerPsi(p, rsb, res.ApiGravity, res.GasSpecificGravity, res.ReservoirTempF);
            bo = p <= activePb
                ? StandingBoRbStb(rs, res.GasSpecificGravity, gammaO, res.ReservoirTempF)
                : bob * Math.Exp(-co * (p - activePb));
            muo = OilViscosityCp(p, activePb, rs, rsb, res.ApiGravity, res.ReservoirTempF);
            z = DranchukAbuKassemZ(p, res.ReservoirTempF, res.GasSpecificGravity);
            bg = BgFt3Scf(z, res.ReservoirTempF, p);
            rhoO = OilDensityLbFt3(gammaO, res.GasSpecificGravity, rs, bo);
            rhoG = GasDensityLbFt3(p, res.ReservoirTempF, res.GasSpecificGravity, z);
            return p;
        }

        evalP(res.ReservoirPressurePsi, out double resRs, out double resBo, out double resMuo, out _, out _, out _, out _, out double resCo);
        evalP(sandfacePwfPsi, out double sfRs, out double sfBo, out double sfMuo, out double sfZ, out _, out _, out _, out _);
        double muobCp = OilViscosityCp(activePb, activePb, rsb, rsb, res.ApiGravity, res.ReservoirTempF);
        double viscMult = Math.Max(0.25, sfMuo / Math.Max(0.05, muobCp));
        double twoPhaseFrac = sandfacePwfPsi < activePb
            ? Math.Clamp((activePb - sandfacePwfPsi) / Math.Max(1.0, activePb), 0.0, 1.0)
            : 0.0;
        double bubbleTol = Math.Max(15.0, res.ReservoirPressurePsi * 0.012);
        bool atFirstBubble = Math.Abs(sandfacePwfPsi - activePb) <= bubbleTol && sandfacePwfPsi < res.ReservoirPressurePsi - 1.0;
        double sandfaceGasSatPct = atFirstBubble
            ? 1.5
            : (sandfacePwfPsi < activePb ? 2.0 + Math.Pow(twoPhaseFrac, 0.85) * 44.0 : 0.0);
        double sandfaceKro = sandfacePwfPsi < activePb
            ? Math.Clamp(1.0 - 0.78 * Math.Pow(twoPhaseFrac, 0.9), 0.18, 1.0)
            : 1.0;

        double zb = DranchukAbuKassemZ(activePb, res.ReservoirTempF, res.GasSpecificGravity);
        double bubbleIntensity = sandfacePwfPsi < activePb
            ? Math.Clamp((activePb - sandfacePwfPsi) / Math.Max(100.0, activePb), 0.0, 1.0)
            : 0.0;

        // Boyle's Law isothermal/real-gas bubble radius expansion scale relative to nucleation at Pb
        double bubbleRadiusScale = sandfacePwfPsi < activePb
            ? Math.Clamp(Math.Pow((sfZ * activePb) / Math.Max(14.7, sandfacePwfPsi * zb), 1.0 / 3.0), 1.0, 3.8)
            : 0.0;

        double whZ = DranchukAbuKassemZ(Math.Max(14.7, wellheadPressurePsi), wellheadTempF, res.GasSpecificGravity);
        double whRhoG = GasDensityLbFt3(Math.Max(14.7, wellheadPressurePsi), wellheadTempF, res.GasSpecificGravity, whZ);

        double maxP = Math.Max(res.ReservoirPressurePsi * 1.15, activePb * 1.35);
        int pts = 28;
        var curve = new List<PvtPoint>(pts + 1);
        for (int i = 0; i <= pts; i++)
        {
            double p = 14.7 + (maxP - 14.7) * i / pts;
            evalP(p, out double rs, out double bo, out double muo, out double z, out double bg, out double rhoO, out double rhoG, out _);
            double rScale = p < activePb
                ? Math.Clamp(Math.Pow((z * activePb) / Math.Max(14.7, p * zb), 1.0 / 3.0), 1.0, 3.8)
                : 0.0;
            curve.Add(new PvtPoint(p, rs, bo, muo, z, bg, rhoO, rhoG, rScale));
        }

        return new PvtResult(
            standingPb,
            activePb,
            gammaO,
            resRs,
            resBo,
            resMuo,
            resCo,
            sfRs,
            sfBo,
            sfZ,
            bubbleIntensity,
            bubbleRadiusScale,
            whZ,
            whRhoG,
            curve,
            sfMuo,
            sandfaceKro,
            sandfaceGasSatPct,
            viscMult);
    }
}
