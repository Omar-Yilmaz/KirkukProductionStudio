using KirkukProductionStudio.Core.Models;

namespace KirkukProductionStudio.Core.Catalog;

public static class ExplainerCatalog
{
    public static IReadOnlyDictionary<UnitId, ExplainerDefinition> All { get; } = new Dictionary<UnitId, ExplainerDefinition>
    {
        [UnitId.Reservoir] = new ExplainerDefinition(
            UnitId.Reservoir,
            "UP-01",
            "Reservoir Matrix & Sandface Inflow",
            "مكمن الإنتاج والتدفق نحو قاع البئر",
            "PE5–PE17 & Tarek Ahmed 3E Ch. 7",
            "Hydrocarbons migrate radially through porous reservoir rock from average drainage pressure (Pr) toward the sandface (Pwf). Above bubble-point (Pwf ≥ Pb), single-phase oil obeys linear Darcy PSS flow. Once Pwf drops below Pb, solution gas nucleates into micro-bubbles that expand per Boyle's Law, lowering oil relative permeability (kro) and bending the IPR curve into a parabolic Vogel / Standing / Wiggins / Fetkovich / Klins-Clark deliverability trajectory.",
            "تنتقل الهيدروكربونات قطرياً عبر المسام من متوسط ضغط المكمن (Pr) نحو جدار البئر (Pwf). فوق ضغط الفقاعة (Pwf ≥ Pb) يتبع النفط التدفق الخطي لقانون دارسي. وعند انخفاض Pwf تحت ضغط الفقاعة Pb تتحرر فقاعات الغاز الأولى وتتوسع وفق قانون بويل، مما يخفض النفاذية النسبية للنفط (kro) ويحول منحنى IPR إلى علاقة لا خطية (فوغل / ستاندنغ / ويغينز / فيتكوفيتش / كلينز-كلارك).",
            new List<FormulaItem>
            {
                new("Darcy PSS Productivity Index", "معامل الإنتاجية (دارسي)", @"J = \frac{0.00708\,k\,h}{\mu_o B_o \left[\ln(r_e/r_w) - 0.75 + s\right]}"),
                new("Undersaturated Vogel IPR (Pwf < Pb)", "معادلة فوغل للمكمن غير المشبع", @"\begin{aligned} Q_o &= J(p_r - p_b) \\ &\quad + \frac{J p_b}{1.8}\!\left[1 - 0.2\frac{p_{wf}}{p_b} - 0.8\left(\frac{p_{wf}}{p_b}\right)^2\right] \end{aligned}"),
                new("Fetkovich / Klins-Clark Non-Linear", "معادلة فيتكوفيتش وكلينز-كلارك", @"\begin{aligned} Q_o &= C(p_r^2 - p_{wf}^2)^n \\ \frac{Q_o}{Q_{o,\max}} &= 1 - 0.295\frac{p_{wf}}{p_r} - 0.705\left(\frac{p_{wf}}{p_r}\right)^d \end{aligned}"),
                new("Boyle's Bubble Growth (P < Pb)", "تمدد فقاعات الغاز وفق قانون بويل", @"\frac{r_b(p)}{r_b(p_b)} = \left(\frac{Z(p)\,p_b}{p\,Z_b}\right)^{1/3}")
            }),

        [UnitId.Wellbore] = new ExplainerDefinition(
            UnitId.Wellbore,
            "UP-02",
            "Production Tubing & Vertical Lift (VLP)",
            "أنبوب الإنتاج والرفع العمودي متعدد الأطوار",
            "PE18–PE19 & Beggs & Brill (1973)",
            "Multiphase oil, water, and evolving gas climb from the tubing shoe (Pwf) to the wellhead (Pwh). Per-segment Beggs & Brill (1973) determines local flow regime (Segregated, Transition, Intermittent, Distributed), inclined liquid holdup HL(z), and two-phase friction per depth step—while Poettmann-Carpenter, Ros, and Gilbert Working Charts remain selectable for PE18–PE19.",
            "يصعد الخليط متعدد الأطوار (نفط وماء وغاز متحرر) من أسفل أنبوب الإنتاج (Pwf) إلى رأس البئر (Pwh). يحسب نموذج بيكز وبريل (1973) لكل مقطع نظام الجريان، واحتجاز السائل HL(z)، والاحتكاك ثنائي الطور مع إبقاء علاقات بويتمان-كاربنتر وروس وغيلبرت للمقارنة.",
            new List<FormulaItem>
            {
                new("Beggs & Brill (1973) Segment Gradient", "تدرج الضغط (بيكز وبريل 1973)", @"\begin{aligned} \left(\frac{dP}{dL}\right)_{\text{tot}} &= \frac{\frac{\rho_s g \sin\theta}{144 g_c} + \frac{f_{tp}\rho_{ns} v_m^2}{288 g_c d}}{1 - E_k} \\ \rho_s &= H_L(\theta)\rho_L + (1 - H_L(\theta))\rho_g \end{aligned}"),
                new("Liquid Holdup & Slip Multiplier", "احتجاز السائل ومعامل الاحتكاك", @"\begin{aligned} H_L(\theta) &= H_L(0)\,\psi(\theta), \quad y = \frac{\lambda_L}{H_L(\theta)^2} \\ f_{tp} &= f_n\,e^{S(y)}, \quad \alpha_g(z) = 1 - H_L(z) \end{aligned}"),
                new("Poettmann-Carpenter / Ros (PE18)", "علاقة بويتمان-كاربنتر وروس", @"\left(\frac{dP}{dh}\right)_{\text{PC}} = \frac{1}{144}\left[\bar{\rho}_{\text{avg}} + \frac{3.3567\times 10^{-6} Q_L^2 M^2 f}{d^5 \bar{\rho}_{\text{avg}}}\right]")
            }),

        [UnitId.WellheadChoke] = new ExplainerDefinition(
            UnitId.WellheadChoke,
            "UP-03",
            "Christmas Tree & Adjustable Surface Choke",
            "شجرة الميلاد وخانق رأس البئر القابل للتعديل",
            "Sachdeva (1986) Two-Phase Choke & Black-Oil DAK JT",
            "Rotating the choke handwheel alters the orifice diameter (S64 in 1/64-in). Sachdeva (1986) solves critical and subcritical two-phase mass flux continuously across the throat, isolating downhole pressure when downstream-to-upstream ratio falls below yc. Isenthalpic throttling triggers real-gas Joule-Thomson cooling computed from the Dranchuk-Abu-Kassem (∂Z/∂T)_P derivative.",
            "تدوير عجلة الخانق يغير قطر الفوهة (S64 بوحدة 1/64 إنش). يحل نموذج ساشديفا (1986) الجريان الحرج ودون الحرج ثنائي الطور بسلاسة، بينما يُحسب تبريد جول-طومسون (ΔT_JT) مباشرة من مشتقة معامل الانضغاط الحقيقي للغاز (∂Z/∂T)_P.",
            new List<FormulaItem>
            {
                new("Sachdeva (1986) Two-Phase Mass Flux", "نموذج ساشديفا للخانق ثنائي الطور", @"\begin{aligned} G_2 &= \sqrt{2 g_c (144 P_1)\frac{(1-x_g)v_L(1-y) + \frac{n}{n-1}x_g v_{g1}(1-y^{\frac{n-1}{n}})}{\left[x_g v_{g1} y^{-1/n} + (1-x_g)v_L\right]^2}} \\ y &= \max\!\left(\frac{P_{\text{dsc}}}{P_{wh}},\, y_c\right) \end{aligned}"),
                new("Black-Oil Real-Gas Joule-Thomson Cooling", "تبريد جول-طومسون من الغاز الحقيقي", @"\mu_{JT,g} = \frac{R T^2}{M_g c_{p,g} P}\left(\frac{\partial Z}{\partial T}\right)_P, \quad \Delta T_{JT} = \int_{P_{\text{dsc}}}^{P_{wh}} \mu_{JT,\text{mix}}\,dP")
            }),

        [UnitId.FlowlineManifold] = new ExplainerDefinition(
            UnitId.FlowlineManifold,
            "MS-01",
            "Gathering Flowlines & Production Manifold",
            "خطوط الجريان السطحية ومجمع الإنتاج",
            "PE20 (CW9), Beggs & Brill (1973) & API RP 14E",
            "Horizontal surface flowlines carry three-phase fluid from the wellhead choke manifold to the HP separator. Segment-by-segment Beggs & Brill (θ = 0°) determines two-phase holdup, flow regime, and frictional pressure drop while keeping mixture velocity below the API RP 14E erosional limit Ve = C / sqrt(ρm).",
            "تنقل خطوط الجريان الأفقية الموائع ثلاثية الأطوار من رأس البئر إلى العازلة عالية الضغط. يحسب نموذج بيكز وبريل لكل مقطع (θ = 0°) احتجاز السائل ونظام الجريان وهبوط الضغط الاحتكاكي مع إبقاء السرعة دون حد API RP 14E.",
            new List<FormulaItem>
            {
                new("Horizontal Beggs & Brill Gradient (θ = 0°)", "تدرج بيكز وبريل الأفقي", @"\begin{aligned} \left(\frac{dP}{dL}\right)_{\text{horiz}} &= \frac{f_{tp}\,\rho_{ns}\,v_m^2}{288\,g_c\,d_f\,(1 - E_k)} \\ L_{\text{eq},th} &= L_f + L_{\text{eq},\text{sep}} \end{aligned}"),
                new("API RP 14E Erosional Velocity", "حد سرعة التآكل المعياري", @"V_e = \frac{C}{\sqrt{\rho_m}} \;\; [\text{ft/s}], \quad \frac{v_m}{V_e} < 1.0")
            }),

        [UnitId.SeparatorTrain] = new ExplainerDefinition(
            UnitId.SeparatorTrain,
            "MS-02",
            "3-Stage Separation Train (HP → MP → LP → Tank)",
            "منظومة العزل ثلاثية المراحل وخزان التجميع",
            "Tarek Ahmed 3E Ch. 15 (Eq. 15-16..15-43, Ex. 15-6)",
            "Stepped pressure reduction (HP → MP → LP → Stock Tank) sequentially flashes light components (N2, C1, C2) before final stabilization so intermediate hydrocarbons (C3–C6) remain trapped in the crude rather than stripped by massive single-stage vapor liberation. Gravity settling inside each vessel stratifies gas (top mist extractor), crude oil (middle weir), and free water (bottom boot). Optimum 1st-stage pressure maximizes stock-tank API while minimizing Bo and GOR.",
            "يؤدي خفض الضغط تدريجياً (عالية → متوسطة → واطئة → خزان) إلى تحرير الغازات الخفيفة أولاً، مما يمنع سحب المركبات الوسطية (C3–C6) مع الغاز ويحقق أعلى عائد نفطي وأعلى API وأقل Bo. يفصل الجذب داخل كل عازلة طبقات الغاز والنفط والماء الحر.",
            new List<FormulaItem>
            {
                new("Rachford-Rice Flash Balance", "معادلة راشفورد-رايس للتبخير الوميضي", @"\begin{aligned} f(n_v) &= \sum_{i=1}^{N} \frac{z_i (K_i - 1)}{1 + n_v (K_i - 1)} = 0 \\ x_i &= \frac{z_i}{1 + n_v(K_i - 1)}, \quad y_i = K_i x_i \end{aligned}"),
                new("Standing (1979) Equilibrium K-Value", "ثوابت التوازن الحراري (ستاندنغ)", @"\begin{aligned} K_i &= \frac{1}{p}\,10^{\,a + c F_i} \\ F_i &= b_i\!\left(\frac{1}{T_{bi}} - \frac{1}{T}\right) \end{aligned}"),
                new("Stock-Tank GOR & Bo (Tarek Eq. 15-42/43)", "نسبة الغاز للنفط ومعامل التكوين الحجمي", @"\begin{aligned} R_s &= 2130.331\,\frac{n_{v,t}\,\rho_{o,\text{st}}}{n_{L,\text{st}}\,M_{a,\text{st}}} \\ B_o &= \frac{M_a\,\rho_{o,\text{st}}}{\rho_o\,n_{L,\text{st}}\,M_{a,\text{st}}} \end{aligned}")
            }),

        [UnitId.TreaterDesalter] = new ExplainerDefinition(
            UnitId.TreaterDesalter,
            "MS-03",
            "Heater-Treater & Electrostatic Desalter",
            "وحدة التسخين والمعالجة وإزالة الأملاح الكهروستاتيكية",
            "Midstream Field Crude Conditioning",
            "Tight water-in-oil emulsions leaving the LP separator cannot meet pipeline export specs (BS&W ≤ 0.5%, Salt ≤ 10 PTB). Heating the crude drops continuous-phase oil viscosity (μo), accelerating Stokes droplet settling. Fresh wash water dilutes brine droplets before a high-voltage AC/DC electrostatic grid coalesces dispersed water drops for gravity drawdown.",
            "المستحلبات الدقيقة (ماء في نفط) الخارجة من العازلات لا تطابق مواصفات التصدير (BS&W ≤ 0.5%، أملاح ≤ 10 PTB). يقلل التسخين من لزوجة النفط ويسرّع ترسيب ستوكس، ثم يخلط ماء غسيل عذب لتخفيف الملوحة قبل دمج القطيرات بالمجال الكهربائي عالي الفولتية.",
            new List<FormulaItem>
            {
                new("Heater Thermal Duty", "الحمل الحراري للمسخن", @"\dot{Q} = \left(\dot{m}_o c_{p,o} + \dot{m}_w c_{p,w}\right)\Delta T"),
                new("Stokes Droplet Settling Velocity", "سرعة ترسيب قطرات الماء (ستوكس)", @"v_t = \frac{g\,d_p^2\,(\rho_w - \rho_o)}{18\,\mu_o}")
            }),

        [UnitId.ProducedWater] = new ExplainerDefinition(
            UnitId.ProducedWater,
            "MS-04",
            "Produced Water Skim Vessel & Hydrocyclone",
            "وحدة معالجة المياه المنتجة (الفاصل الجاذبي والهيدروسايكلون)",
            "Midstream Water Polishing & Reinjection Header",
            "Free formation water from the HP separator and wash brine from the desalter carry dispersed oil droplets. A skim drum recovers large oil slugs, followed by high-G swirl acceleration inside a deoiling hydrocyclone to push lighter oil droplets to the axial core for recovery, polishing produced water below 29 mg/L for safe reinjection or disposal.",
            "تحمل المياه المفصولة من العازلة ووحدة إزالة الأملاح قطيرات نفط عالقة. يلتقط وعاء القشط القطرات الكبيرة ثم يولّد الهيدروسايكلون تسارعاً طارداً مركزياً عالياً يدفع النفط الخفيف إلى المحور المركزي لاسترجاعه وتنقية المياه دون حد 29 mg/L لإعادة الحقن.",
            new List<FormulaItem>
            {
                new("Hydrocyclone Oil Removal Efficiency", "كفاءة فصل النفط في الهيدروسايكلون", @"\eta_{\text{hydro}} = 1 - \frac{C_{\text{oil,out}}}{C_{\text{oil,in}}} = f\!\left(\Delta P_{\text{reject}},\, \Delta\rho,\, \mu_w\right)")
            }),

        [UnitId.GasConditioning] = new ExplainerDefinition(
            UnitId.GasConditioning,
            "MS-05",
            "Gas Scrubber, Compressor & TEG Dehydrator",
            "كاشط الغاز والضاغط ووحدة التجفيف بالـ TEG",
            "Midstream Field Gas Conditioning",
            "Separated gas from HP/MP/LP vessels passes through an inlet scrubber to drop condensed natural gas liquids, enters multi-stage polytropic compression with intercooling to transmission pressure, and contacts lean Triethylene Glycol (TEG) counter-currently in an absorber tower to strip water vapor below 7 lb/MMscf—preventing pipeline corrosion and hydrate plugging.",
            "يمر الغاز المفصول عبر كاشط لإزالة المتكثفات السائلة، ثم يُضغط عبر مراحل متعددة مع التبريد البيني للوصول لضغط خط النقل، ويدخل برج الامتصاص بالـ TEG لخفض المحتوى المائي دون 7 lb/MMscf لمنع التآكل وتكوّن الهيدرات في الخط.",
            new List<FormulaItem>
            {
                new("Stage-by-Stage Recompression (LP → MP → HP)", "إعادة الضغط المرحلية لغاز العازلات", @"\begin{aligned} W_{\text{tot}} &= W_{\text{VRU+LP}\to\text{MP}} + W_{\text{MP}\to\text{HP}} + W_{\text{HP}\to\text{Sales}} \\ W_k &= \frac{22.0\,Q_{g,k}\,N_s\,Z_{\text{avg}}}{\eta_p}\left(\frac{k}{k-1}\right)\left[r_k^{\frac{k-1}{k N_s}} - 1\right] \end{aligned}")
            }),

        [UnitId.StorageLactExport] = new ExplainerDefinition(
            UnitId.StorageLactExport,
            "MS-06",
            "Field Storage, LACT Metering & Export Pipeline",
            "خزانات التجميع، عداد LACT وضخ خط التصدير (نهاية Midstream)",
            "API MPMS & Transmission Pipeline Hydraulics",
            "Treated stabilized crude enters atmospheric storage tanks equipped with a Vapor Recovery Unit (VRU), flows through a Lease Automatic Custody Transfer (LACT) positive-displacement / Coriolis skid with BS&W monitor and proving loop to certify net standard barrels, and is boosted by centrifugal export pumps through the main transmission pipeline (strictly ending Midstream before any downstream refinery).",
            "يدخل النفط المعالج والمستقر إلى خزانات الحقل المزودة بوحدة استرجاع الأبخرة (VRU)، ثم يُقاس بدقة تجارية عبر وحدة LACT المزودة بمجس BS&W وحلقة معايرة لحساب البراميل القياسية الصافية، وتدفعه مضخات التصدير الطاردة المركزية عبر خط النقل الرئيسي (نهاية مرحلة Midstream).",
            new List<FormulaItem>
            {
                new("LACT Net Standard Oil Rate", "معدل النفط القياسي الصافي عبر LACT", @"Q_{\text{net}} = Q_{\text{gross}} \cdot MF \cdot \left(1 - \frac{\text{BS\&W}\%}{100}\right)"),
                new("Export Pump Hydraulic Horsepower", "القدرة الهيدروليكية لمضخة التصدير", @"\begin{aligned} \text{HP}_{\text{pump}} &= \frac{Q_{\text{gpm}}\,\Delta P_{\text{head}}}{1714\,\eta_{\text{pump}}} \\ \Delta P_{\text{pipe}} &= \frac{f (L/d)\,\rho_o v^2}{288\,g_c} \end{aligned}")
            })
    };
}
