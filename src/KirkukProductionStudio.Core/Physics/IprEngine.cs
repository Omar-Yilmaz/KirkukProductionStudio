using KirkukProductionStudio.Core.Models;

namespace KirkukProductionStudio.Core.Physics;

public static class IprEngine
{
    public static double ComputeDarcyProductivityIndex(ReservoirInputs res, double muoCp, double boRbStb)
    {
        double denom = Math.Max(0.15, Math.Log(Math.Max(1.5, res.DrainageRadiusFt / Math.Max(0.05, res.WellboreRadiusFt))) - 0.75 + res.SkinFactor);
        return Math.Max(0.01, 0.00708 * res.PermeabilityMd * res.NetPayFt / (Math.Max(0.05, muoCp) * Math.Max(0.8, boRbStb) * denom));
    }

    public static double ComputeHorizontalJ(ReservoirInputs res, double muoCp, double boRbStb)
    {
        double reh = Math.Sqrt(Math.Max(1.0, res.DrainageAreaAcres) * 43560.0 / Math.PI);
        double l = Math.Max(50.0, res.HorizontalLengthFt);
        double h = Math.Max(2.0, res.NetPayFt);
        double kh = Math.Max(0.1, res.PermeabilityMd);
        double kv = Math.Max(0.1, res.VerticalPermeabilityMd);
        double rw = Math.Max(0.05, res.WellboreRadiusFt);
        double b = Math.Sqrt(kh / kv);

        double halfL = l / 2.0;
        double a = halfL * Math.Pow(0.5 + Math.Sqrt(0.25 + Math.Pow(reh / halfL, 4)), 0.5);
        double denomCommon = Math.Max(0.1, muoCp) * Math.Max(0.8, boRbStb);

        return res.HorizontalMethod switch
        {
            HorizontalCorrelationKind.Borisov =>
                (0.00708 * kh * h) / (denomCommon * (Math.Log(4.0 * reh / l) + (h / l) * Math.Log(h / (2.0 * Math.PI * rw)))),
            HorizontalCorrelationKind.GigerReissJourdan =>
                EvaluateGigerReiss(kh, l, h, b, reh, rw, denomCommon),
            HorizontalCorrelationKind.RenardDupuy =>
                EvaluateRenardDupuy(kh, h, l, a, b, rw, denomCommon),
            _ => EvaluateJoshi(kh, h, l, a, b, rw, denomCommon)
        };
    }

    private static double EvaluateGigerReiss(double kh, double l, double h, double b, double reh, double rw, double denomCommon)
    {
        double x = l / (2.0 * reh);
        double arg = (1.0 + Math.Sqrt(Math.Max(0.0, 1.0 - x * x))) / Math.Max(1e-6, x);
        double denom = (1.0 / h) * Math.Log(arg) + (b * b / l) * Math.Log(Math.Max(1.0001, h / (2.0 * rw)));
        return (0.00708 * kh) / (denomCommon * Math.Max(1e-6, denom));
    }

    private static double EvaluateJoshi(double kh, double h, double l, double a, double b, double rw, double denomCommon)
    {
        double halfL = l / 2.0;
        double rTerm = (a + Math.Sqrt(Math.Max(0.0, a * a - halfL * halfL))) / halfL;
        double denom = Math.Log(Math.Max(1.0001, rTerm)) + (b * h / l) * Math.Log(Math.Max(1.0001, (b * h) / (2.0 * rw)));
        return (0.00708 * kh * h) / (denomCommon * denom);
    }

    private static double EvaluateRenardDupuy(double kh, double h, double l, double a, double b, double rw, double denomCommon)
    {
        double rwPrime = ((1.0 + b) / (2.0 * b)) * rw;
        double ratio = Math.Max(1.0001, 2.0 * a / l);
        double acoshVal = Math.Log(ratio + Math.Sqrt(ratio * ratio - 1.0));
        double denom = acoshVal + (b * h / l) * Math.Log(Math.Max(1.0001, h / (2.0 * Math.PI * rwPrime)));
        return (0.00708 * kh * h) / (denomCommon * denom);
    }

    public static double KlinsClarkExponent(double prPsi, double pbPsi)
        => (0.28 + 0.72 * (prPsi / Math.Max(14.7, pbPsi))) * (1.24 + 0.001 * pbPsi);

    public static IprResult Compute(ReservoirInputs res, PvtResult pvt)
    {
        double pr = Math.Max(50.0, res.ReservoirPressurePsi);
        double pb = Math.Max(14.7, res.BubblePointPressurePsi);
        double prf = Math.Clamp(res.FutureReservoirPressurePsi, 50.0, pr);

        double j = res.UseDarcyProperties
            ? ComputeDarcyProductivityIndex(res, pvt.ReservoirMuoCp, pvt.ReservoirBoRbStb)
            : Math.Max(0.01, res.ProductivityIndex);

        double qob = 0.0;
        double qomax = 0.0;
        double futureQomax = 0.0;
        double dKlins = KlinsClarkExponent(pr, pb);
        double nFet = Math.Clamp(res.FetkovichN, 0.4, 1.0);
        double cFet = Math.Max(1e-8, res.FetkovichC);
        double horizJ = 0.0;
        double horizRate = 0.0;

        double oilZoneJ = 0.0, oilZonePs = 0.0, waterZoneJ = 0.0, waterZonePs = 0.0, crossP = 0.0, crossQ = 0.0;

        switch (res.Model)
        {
            case IprModelKind.DarcySaturated:
                qomax = j * pr;
                futureQomax = j * prf;
                break;

            case IprModelKind.VogelSaturated:
                if (res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0 && res.TestPwfPsi < pr)
                {
                    double r = res.TestPwfPsi.Value / pr;
                    double denom = Math.Max(1e-4, 1.0 - 0.2 * r - 0.8 * r * r);
                    qomax = res.TestRateStbd.Value / denom;
                    j = 1.8 * qomax / pr;
                }
                else
                {
                    qomax = j * pr / 1.8;
                }
                futureQomax = qomax * Math.Pow(prf / pr, 2);
                break;

            case IprModelKind.VogelUndersaturated:
                if (pr > pb)
                {
                    if (!res.UseDarcyProperties && res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0 && res.TestPwfPsi < pr)
                    {
                        double pwfT = res.TestPwfPsi.Value;
                        if (pwfT >= pb)
                        {
                            j = res.TestRateStbd.Value / (pr - pwfT);
                        }
                        else
                        {
                            double r = pwfT / pb;
                            j = res.TestRateStbd.Value / ((pr - pb) + (pb / 1.8) * (1.0 - 0.2 * r - 0.8 * r * r));
                        }
                    }
                    qob = j * (pr - pb);
                    qomax = qob + j * pb / 1.8;
                }
                else
                {
                    qomax = j * pr / 1.8;
                }
                futureQomax = prf > pb
                    ? j * (prf - pb) + j * pb / 1.8
                    : (j * pb / 1.8) * Math.Pow(prf / pb, 2);
                break;

            case IprModelKind.StandingFlowEfficiency:
            {
                double fe = Math.Clamp(res.FlowEfficiency, 0.25, 2.5);
                if (res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0 && res.TestPwfPsi < pr)
                {
                    double ratio = res.TestPwfPsi.Value / pr;
                    qomax = res.TestRateStbd.Value / Math.Max(1e-4, (1.0 - ratio) * (1.0 + 0.8 * ratio));
                }
                else
                {
                    qomax = j * pr / 1.8;
                }
                double jpStar = 1.8 * qomax / pr;
                double presMuo = res.PresentMuo ?? pvt.ReservoirMuoCp;
                double presBo = res.PresentBo ?? pvt.ReservoirBoRbStb;
                double mobPresent = Math.Max(1e-6, res.PresentKro / (Math.Max(0.1, presMuo) * Math.Max(0.8, presBo)));
                double mobFuture = Math.Max(1e-6, res.FutureKro / (Math.Max(0.1, res.FutureMuo) * Math.Max(0.8, res.FutureBo)));
                // When FE = 1.0 use Standing's Future IPR mobility ratio; when FE != 1.0 show damaged/stimulated Qmax
                double jfStar = jpStar * (mobFuture / mobPresent);
                futureQomax = (jfStar * prf / 1.8);
                if (Math.Abs(fe - 1.0) > 1e-4)
                {
                    qomax = qomax * (1.8 * fe - 0.8 * fe * fe) / 1.0; // Standing FE scaling at pwf=0 (q/q_ideal at FE)
                    // Clamp Standing skin curve accurately per point below
                }
                break;
            }

            case IprModelKind.WigginsThreePhase:
                if (res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0 && res.TestPwfPsi < pr)
                {
                    double r = res.TestPwfPsi.Value / pr;
                    qomax = res.TestRateStbd.Value / Math.Max(1e-4, 1.0 - 0.52 * r - 0.48 * r * r);
                }
                else
                {
                    qomax = j * pr / 1.52;
                }
                double ratioP = prf / pr;
                futureQomax = qomax * (0.15 * ratioP + 0.84 * ratioP * ratioP);
                break;

            case IprModelKind.FetkovichPowerLaw:
                if (res.MultiRateTests.Count >= 2)
                {
                    FitFetkovichLogLog(pr, res.MultiRateTests, out nFet, out cFet);
                }
                qomax = cFet * Math.Pow(pr * pr, nFet);
                double cFuture = cFet * (prf / pr);
                futureQomax = cFuture * Math.Pow(prf * prf, nFet);
                break;

            case IprModelKind.KlinsClark:
                if (res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0 && res.TestPwfPsi < pr)
                {
                    double r = res.TestPwfPsi.Value / pr;
                    qomax = res.TestRateStbd.Value / Math.Max(1e-4, 1.0 - 0.295 * r - 0.705 * Math.Pow(r, dKlins));
                }
                else
                {
                    qomax = j * pr / (0.295 + 0.705 * dKlins);
                }
                double jpStarKc = 1.8 * qomax / pr;
                futureQomax = (jpStarKc * (prf / pr) * prf) / (0.295 + 0.705 * KlinsClarkExponent(prf, pb));
                break;

            case IprModelKind.MuskatEvingerCase3:
                if (res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0 && res.TestPwfPsi < pr)
                {
                    double pwfT = res.TestPwfPsi.Value;
                    j = pwfT >= pb
                        ? res.TestRateStbd.Value / (pr - pwfT)
                        : res.TestRateStbd.Value / ((pr - pb) + (pb * pb - pwfT * pwfT) / (2.0 * pb));
                }
                qob = j * Math.Max(0.0, pr - pb);
                qomax = j * (Math.Max(0.0, pr - pb) + pb / 2.0);
                futureQomax = prf > pb ? j * ((prf - pb) + pb / 2.0) : j * (prf * prf) / (2.0 * pb);
                break;

            case IprModelKind.CommingledZonal:
            {
                if (res.MultiRateTests.Count >= 2)
                {
                    FitCommingledZones(res.MultiRateTests, out oilZoneJ, out oilZonePs, out waterZoneJ, out waterZonePs);
                }
                else
                {
                    oilZoneJ = 0.0845; oilZonePs = 1373.0;
                    waterZoneJ = 0.0326; waterZonePs = 2528.0;
                }
                crossP = (oilZoneJ * oilZonePs + waterZoneJ * waterZonePs) / Math.Max(1e-6, oilZoneJ + waterZoneJ);
                crossQ = waterZoneJ * Math.Max(0.0, waterZonePs - crossP);
                j = oilZoneJ + waterZoneJ;
                qomax = oilZoneJ * oilZonePs + waterZoneJ * waterZonePs;
                futureQomax = qomax * 0.85;
                break;
            }

            case IprModelKind.HorizontalWell:
                horizJ = ComputeHorizontalJ(res, pvt.ReservoirMuoCp, pvt.ReservoirBoRbStb);
                j = horizJ;
                double evalPwf = res.TestPwfPsi ?? (pr - 500.0);
                horizRate = horizJ * Math.Max(0.0, pr - evalPwf);
                if (pr > pb)
                {
                    qob = horizJ * (pr - pb);
                    qomax = qob + horizJ * pb / 1.8;
                }
                else
                {
                    qomax = horizJ * pr / 1.8;
                }
                futureQomax = horizJ * prf;
                break;
        }

        double EvalRate(double pwf, double pAvg, double qMaxAtP, bool isFuture)
        {
            if (pwf >= pAvg) return 0.0;
            pwf = Math.Max(0.0, pwf);
            switch (res.Model)
            {
                case IprModelKind.DarcySaturated:
                    return j * (pAvg - pwf);
                case IprModelKind.VogelSaturated:
                {
                    double r = pwf / pAvg;
                    return qMaxAtP * (1.0 - 0.2 * r - 0.8 * r * r);
                }
                case IprModelKind.VogelUndersaturated:
                case IprModelKind.HorizontalWell:
                    if (pAvg <= pb)
                    {
                        double r = pwf / pAvg;
                        return qMaxAtP * (1.0 - 0.2 * r - 0.8 * r * r);
                    }
                    if (pwf >= pb) return j * (pAvg - pwf);
                    double qAtPb = j * (pAvg - pb);
                    double r2 = pwf / pb;
                    return qAtPb + (j * pb / 1.8) * (1.0 - 0.2 * r2 - 0.8 * r2 * r2);
                case IprModelKind.StandingFlowEfficiency:
                {
                    double fe = isFuture ? 1.0 : Math.Clamp(res.FlowEfficiency, 0.25, 2.5);
                    double pEff = pAvg - fe * (pAvg - pwf);
                    if (pEff <= 0.0) pEff = 0.0;
                    double r = pEff / pAvg;
                    double qBase = isFuture ? qMaxAtP : (res.TestRateStbd is > 0 && res.TestPwfPsi is >= 0
                        ? res.TestRateStbd.Value / Math.Max(1e-4, (1.0 - res.TestPwfPsi.Value / pr) * (1.0 + 0.8 * res.TestPwfPsi.Value / pr))
                        : j * pr / 1.8);
                    return qBase * (1.0 - 0.2 * r - 0.8 * r * r);
                }
                case IprModelKind.WigginsThreePhase:
                {
                    double r = pwf / pAvg;
                    return qMaxAtP * (1.0 - 0.52 * r - 0.48 * r * r);
                }
                case IprModelKind.FetkovichPowerLaw:
                {
                    double cUse = isFuture ? cFet * (pAvg / pr) : cFet;
                    return cUse * Math.Pow(Math.Max(0.0, pAvg * pAvg - pwf * pwf), nFet);
                }
                case IprModelKind.KlinsClark:
                {
                    double dUse = isFuture ? KlinsClarkExponent(pAvg, pb) : dKlins;
                    double r = pwf / pAvg;
                    return qMaxAtP * (1.0 - 0.295 * r - 0.705 * Math.Pow(r, dUse));
                }
                case IprModelKind.MuskatEvingerCase3:
                    if (pAvg <= pb) return j * (pAvg * pAvg - pwf * pwf) / (2.0 * pb);
                    if (pwf >= pb) return j * (pAvg - pwf);
                    return j * ((pAvg - pb) + (pb * pb - pwf * pwf) / (2.0 * pb));
                case IprModelKind.CommingledZonal:
                    return Math.Max(0.0, oilZoneJ * (oilZonePs - pwf)) + Math.Max(0.0, waterZoneJ * (waterZonePs - pwf));
                default:
                    return j * (pAvg - pwf);
            }
        }

        int steps = 40;
        var presentCurve = new List<CurvePoint>(steps + 1);
        var futureCurve = new List<CurvePoint>(steps + 1);
        var oilCurve = new List<CurvePoint>();
        var waterCurve = new List<CurvePoint>();

        double pTop = res.Model == IprModelKind.CommingledZonal ? Math.Max(oilZonePs, waterZonePs) : pr;
        for (int i = 0; i <= steps; i++)
        {
            double pwf = pTop * (1.0 - (double)i / steps);
            double q = EvalRate(pwf, pTop, qomax, false);
            presentCurve.Add(new CurvePoint(q, pwf));

            double pwfF = prf * (1.0 - (double)i / steps);
            double qF = EvalRate(pwfF, prf, futureQomax, true);
            futureCurve.Add(new CurvePoint(qF, pwfF));

            if (res.Model == IprModelKind.CommingledZonal)
            {
                oilCurve.Add(new CurvePoint(oilZoneJ * (oilZonePs - pwf), pwf));
                waterCurve.Add(new CurvePoint(waterZoneJ * (waterZonePs - pwf), pwf));
            }
        }

        return new IprResult(
            res.Model,
            j,
            qob,
            qomax,
            futureQomax,
            dKlins,
            nFet,
            cFet,
            horizJ,
            horizRate,
            oilZoneJ,
            oilZonePs,
            waterZoneJ,
            waterZonePs,
            crossP,
            crossQ,
            presentCurve,
            futureCurve,
            oilCurve,
            waterCurve);
    }

    public static double InterpolatePwfForRate(IprResult ipr, double rateStbd)
    {
        var pts = ipr.PresentCurve;
        if (pts.Count == 0) return 0.0;
        if (rateStbd <= pts[0].Rate) return pts[0].Pressure;
        for (int i = 1; i < pts.Count; i++)
        {
            if (rateStbd <= pts[i].Rate)
            {
                double span = pts[i].Rate - pts[i - 1].Rate;
                double t = span > 1e-9 ? (rateStbd - pts[i - 1].Rate) / span : 0.0;
                return pts[i - 1].Pressure + t * (pts[i].Pressure - pts[i - 1].Pressure);
            }
        }
        return 0.0;
    }

    public static double InterpolateRateForPwf(IprResult ipr, double pwfPsi)
    {
        var pts = ipr.PresentCurve;
        if (pts.Count == 0) return 0.0;
        if (pwfPsi >= pts[0].Pressure) return pts[0].Rate;
        if (pwfPsi <= pts[^1].Pressure) return pts[^1].Rate;
        for (int i = 1; i < pts.Count; i++)
        {
            if (pwfPsi >= pts[i].Pressure)
            {
                double span = pts[i - 1].Pressure - pts[i].Pressure;
                double t = span > 1e-9 ? (pts[i - 1].Pressure - pwfPsi) / span : 0.0;
                return pts[i - 1].Rate + t * (pts[i].Rate - pts[i - 1].Rate);
            }
        }
        return pts[^1].Rate;
    }

    private static void FitFetkovichLogLog(double pr, IReadOnlyList<FlowTestPoint> tests, out double n, out double c)
    {
        // Linear regression of log10(q) = log10(C) + n * log10(pr^2 - pwf^2)
        double sx = 0, sy = 0, sxx = 0, sxy = 0;
        int m = 0;
        foreach (var t in tests)
        {
            double dp2 = pr * pr - t.PwfPsi * t.PwfPsi;
            if (dp2 <= 0 || t.RateStbd <= 0) continue;
            double x = Math.Log10(dp2);
            double y = Math.Log10(t.RateStbd);
            sx += x; sy += y; sxx += x * x; sxy += x * y;
            m++;
        }
        if (m < 2)
        {
            n = 0.854; c = 0.00079; return;
        }
        double denom = m * sxx - sx * sx;
        n = Math.Clamp(Math.Abs(denom) > 1e-12 ? (m * sxy - sx * sy) / denom : 0.854, 0.45, 1.0);
        double logC = (sy - n * sx) / m;
        c = Math.Pow(10.0, logC);
    }

    private static void FitCommingledZones(IReadOnlyList<FlowTestPoint> tests, out double jo, out double pso, out double jw, out double psw)
    {
        static (double j, double ps) FitLinear(IEnumerable<(double q, double p)> pts)
        {
            double sq = 0, sp = 0, sqq = 0, sqp = 0;
            int n = 0;
            foreach (var (q, p) in pts)
            {
                sq += q; sp += p; sqq += q * q; sqp += q * p; n++;
            }
            if (n < 2) return (0.05, 1500.0);
            double denom = n * sqq - sq * sq;
            double slope = Math.Abs(denom) > 1e-12 ? (n * sqp - sq * sp) / denom : -10.0; // pwf = ps - (1/J)*q
            double ps = (sp - slope * sq) / n;
            double j = Math.Abs(slope) > 1e-9 ? -1.0 / slope : 0.05;
            return (Math.Max(0.001, j), Math.Max(100.0, ps));
        }

        var oilPts = tests.Select(t => (t.RateStbd * (1.0 - t.WaterCutPct / 100.0), t.PwfPsi)).ToList();
        var waterPts = tests.Select(t => (t.RateStbd * (t.WaterCutPct / 100.0), t.PwfPsi)).ToList();

        (jo, pso) = FitLinear(oilPts);
        (jw, psw) = FitLinear(waterPts);
    }
}
