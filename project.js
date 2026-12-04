(() => {
  const D = window.PAGE_DATA;
  if (!D) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const MODEL_BY_ID = Object.fromEntries(D.models.map((m) => [m.id, m]));
  const CHAIR_BY_ID = Object.fromEntries(D.chairs.map((c) => [c.id, c]));
  const modelName = (id) => MODEL_BY_ID[id]?.name || id;
  const chairName = (id) => CHAIR_BY_ID[id]?.name || id;

  const fmtSigned = (v, d = 2) => {
    const clean = Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v;
    if (clean === 0) return (0).toFixed(d);
    return `${clean > 0 ? "+" : "−"}${Math.abs(clean).toFixed(d)}`;
  };
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

  /* =========================================================================
     0. Reading Progress & Active Nav
     ========================================================================= */
  const progressBar = $("#read-progress");
  function updateProgress() {
    if (!progressBar) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.width = `${h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)).toFixed(1) : 0}%`;
  }
  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress();

  const navLinks = $$(".topnav a");
  const navSections = navLinks
    .map((a) => ({ a, el: $(a.getAttribute("href")) }))
    .filter((x) => x.el);
  if ("IntersectionObserver" in window && navSections.length) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            navLinks.forEach((a) => a.classList.remove("active"));
            navSections.find((x) => x.el === e.target)?.a.classList.add("active");
          }
        }
      },
      { rootMargin: "-20% 0px -68% 0px" },
    );
    navSections.forEach((x) => io.observe(x.el));
  }

  /* =========================================================================
     1. Overview: Compact 4-Stage Pipeline Diagram
     ========================================================================= */
  const STAGES = {
    independent: {
      title: "Independent review",
      caption:
        "<strong>Stage 1 — Independent review:</strong> Eight LLMs from eight families review each paper alone. Pooled together, they still miss 33–47% of human-raised weaknesses, and their scoring errors are 2–4× as correlated as human reviewers'.",
    },
    rebuttal: {
      title: "Rebuttal",
      caption:
        "<strong>Stage 2 — Rebuttal:</strong> Models read the OpenReview author response. Ratings shift on 8–13% of reviews (16% with replies to each LLM's own critique), yet accuracy does not improve.",
    },
    discussion: {
      title: "Discussion",
      caption:
        "<strong>Stage 3 — Discussion:</strong> Models read peers' reviews and scores. Score spread halves and pairwise error correlation jumps +0.23 to +0.29 on every venue, worsening misjudgments on four of six venues.",
    },
    ac: {
      title: "Area chair",
      caption:
        "<strong>Stage 4 — Area chair:</strong> Nine LLM chairs read the reviews and decide accept/reject. All nine make the same wrong decision on 11.2% of papers with panel reviews (86% false accepts), vs. 5.8% with human reviews.",
    },
  };

  let activeStage = "independent";

  function renderPipeline() {
    $$(".stage-tab").forEach((b) =>
      b.setAttribute("aria-selected", b.dataset.stage === activeStage ? "true" : "false"),
    );

    const nodeW = 196;
    const xs = [58, 286, 514, 742];
    const items = [
      { k: "independent", h: "Human reviews", l: "8 LLMs · 8 families", f: "2–4× error corr." },
      { k: "rebuttal", h: "Author response", l: "Read rebuttal", f: "No accuracy gain" },
      { k: "discussion", h: "Human deliberation", l: "Read peer reviews", f: "+0.25 error corr." },
      { k: "ac", h: "Official decision", l: "9 LLM area chairs", f: "11.2% all-9 wrong" },
    ];

    const humanArrows = [0, 1, 2]
      .map((i) => {
        const x1 = xs[i] + nodeW + 4;
        const x2 = xs[i + 1] - 4;
        return `
          <line x1="${x1}" y1="30" x2="${x2}" y2="30" stroke="#1f6e58" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="4 3"/>
          <polygon points="${x2},30 ${x2 - 6},26.5 ${x2 - 6},33.5" fill="#1f6e58" fill-opacity="0.55"/>
        `;
      })
      .join("");

    // Parallel branching bus from Stage 1 (Independent review) to Stages 2, 3, and 4 (matching Paper §2 setup)
    const c0 = xs[0] + nodeW / 2;
    const targets = [1, 2, 3].map((i) => xs[i] + nodeW / 2);
    const busY = 174;
    const llmBranch = `
      <path d="M ${c0} 152 L ${c0} ${busY} L ${targets[2]} ${busY}" fill="none" stroke="#225780" stroke-opacity="0.45" stroke-width="1.7"/>
      ${targets
        .map(
          (tx) => `
        <line x1="${tx}" y1="${busY}" x2="${tx}" y2="157" stroke="#225780" stroke-opacity="0.45" stroke-width="1.7"/>
        <polygon points="${tx},152 ${tx - 3.8},158.5 ${tx + 3.8},158.5" fill="#225780" fill-opacity="0.65"/>`,
        )
        .join("")}
      <rect x="${c0 + 20}" y="${busY - 8.5}" width="174" height="15" rx="4" fill="#ffffff"/>
      <text x="${c0 + 107}" y="${busY + 2.5}" text-anchor="middle" font-size="9.5" font-weight="600" font-family="JetBrains Mono, monospace" fill="#225780">parallel from Stage 1 reviews</text>
    `;

    const nodes = items
      .map((it, i) => {
        const x = xs[i];
        const act = it.k === activeStage;
        return `
          <g class="pipe-node" data-stage="${it.k}" style="cursor:pointer">
            <rect x="${x}" y="13" width="${nodeW}" height="34" rx="8" fill="#e6f4ef" stroke="${act ? "#1f6e58" : "rgba(31,110,88,0.22)"}" stroke-width="${act ? 1.8 : 1}"/>
            <text x="${x + nodeW / 2}" y="34" text-anchor="middle" font-size="12.5" font-weight="600" fill="#145140">${it.h}</text>
            <line x1="${x + nodeW / 2}" y1="47" x2="${x + nodeW / 2}" y2="73" stroke="rgba(24,34,38,0.18)" stroke-dasharray="3 3"/>
            <rect x="${x}" y="74" width="${nodeW}" height="78" rx="11" fill="${act ? "#eaf2f8" : "#faf9f5"}" stroke="${act ? "#225780" : "rgba(24,34,38,0.14)"}" stroke-width="${act ? 2.1 : 1.1}"/>
            <circle cx="${x + 21}" cy="97" r="9.5" fill="${act ? "#225780" : "#617076"}"/>
            <text x="${x + 21}" y="101" text-anchor="middle" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace" fill="#fff">${i + 1}</text>
            <text x="${x + 37}" y="101" font-size="13" font-weight="700" fill="#182226">${STAGES[it.k].title}</text>
            <text x="${x + 15}" y="122" font-size="11.5" fill="#3b484d">${it.l}</text>
            <rect x="${x + 12}" y="129" width="${nodeW - 24}" height="17" rx="5" fill="${act ? "#fbeceb" : "#f4f2ec"}" stroke="${act ? "#b94438" : "rgba(24,34,38,0.08)"}" stroke-width="0.8"/>
            <text x="${x + nodeW / 2}" y="141" text-anchor="middle" font-size="10.5" font-weight="600" font-family="JetBrains Mono, monospace" fill="${act ? "#8f3026" : "#617076"}">${it.f}</text>
          </g>
        `;
      })
      .join("");

    $("#pipeline-diagram").innerHTML = `
      <svg viewBox="0 0 960 188" role="img" aria-label="Four-stage peer review audit pipeline (parallel from Stage 1)">
        <text x="6" y="34" font-size="10.5" font-weight="700" fill="#145140" font-family="JetBrains Mono, monospace">HUMANS</text>
        <text x="6" y="118" font-size="10.5" font-weight="700" fill="#173f5e" font-family="JetBrains Mono, monospace">LLMs</text>
        ${humanArrows}${llmBranch}${nodes}
      </svg>
    `;

    $$(".pipe-node", $("#pipeline-diagram")).forEach((g) =>
      g.addEventListener("click", () => {
        activeStage = g.dataset.stage;
        renderPipeline();
      }),
    );
    $("#stage-caption").innerHTML = STAGES[activeStage].caption;
  }

  if ($("#pipeline-diagram")) {
    $$(".stage-tab").forEach((b) =>
      b.addEventListener("click", () => {
        activeStage = b.dataset.stage;
        renderPipeline();
      }),
    );
    renderPipeline();
  }

  /* =========================================================================
     2. §1 Where Panels Fail: Scaling, Leaderboard, Blind Spots / Ceiling
     ========================================================================= */
  const scaleState = {
    venue: "2023-25",
    ratingMode: "final",
    k: 8,
    mechTab: "blindspots",
  };

  function getScalingBundle() {
    const v = scaleState.venue;
    const hasInit = v === "ICLR 2021" || v === "ICLR 2025";
    if (hasInit && scaleState.ratingMode === "initial") {
      const pd = D.prediscussion[v];
      return {
        label: `${v} (pre-discussion ratings)`,
        papers: pd.papers,
        llm: pd.initial.llm,
        human: pd.initial.human,
        human_equivalent: null,
        errCorr: pd.initial.error_corr,
      };
    }
    const sc = D.scaling[v];
    return {
      label: v === "2021-22" ? "2021–22 venues" : v === "2023-25" ? "2023–25 venues" : v,
      papers: sc.papers,
      llm: sc.llm,
      human: sc.human,
      human_equivalent: sc.human_equivalent,
      errCorr: D.mechanics[v]
        ? { human_pairs: D.mechanics[v].human_err_corr, llm_pairs: D.mechanics[v].llm_err_corr }
        : null,
    };
  }

  function renderWhereFail() {
    const v = scaleState.venue;
    const isEra = v === "2021-22" || v === "2023-25";
    const hasInit = v === "ICLR 2021" || v === "ICLR 2025";
    $("#predisc-wrap").hidden = !hasInit;
    if (!hasInit) scaleState.ratingMode = "final";

    $$("#era-pills button").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.venue === v ? "true" : "false"),
    );
    $("#venue-select").value = isEra ? "" : v;
    $$("#predisc-pills button").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.ratingMode === scaleState.ratingMode ? "true" : "false"),
    );

    renderScalingChart();
    renderLeaderboard();
    renderBlindSpots();
  }

  function renderScalingChart() {
    const b = getScalingBundle();
    const k = scaleState.k;
    const llmPts = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ k: i, v: b.llm[String(i)] }));
    const humPts = [1, 2, 3].map((i) => ({ k: i, v: b.human[String(i)] }));
    const vals = [...llmPts.flatMap((p) => p.v), ...humPts.flatMap((p) => p.v)];
    const yMin = Math.max(0.05, Math.floor((Math.min(...vals) - 0.03) * 20) / 20);
    const yMax = Math.min(0.75, Math.ceil((Math.max(...vals) + 0.03) * 20) / 20);

    const W = 460;
    const H = 242;
    const m = { t: 14, r: 20, b: 40, l: 42 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const sx = (kk) => m.l + ((kk - 1) / 7) * iw;
    const sy = (val) => m.t + (1 - (val - yMin) / (yMax - yMin)) * ih;
    const poly = (pts) => pts.map((p) => `${sx(p.k).toFixed(1)},${sy(p.v[0]).toFixed(1)}`).join(" ");
    const band = (pts) => {
      const top = pts.map((p) => `${sx(p.k).toFixed(1)},${sy(p.v[2]).toFixed(1)}`);
      const bot = [...pts].reverse().map((p) => `${sx(p.k).toFixed(1)},${sy(p.v[1]).toFixed(1)}`);
      return `M ${top.join(" L ")} L ${bot.join(" L ")} Z`;
    };

    const yTicks = [];
    for (let t = Math.ceil(yMin * 10) / 10; t <= yMax + 1e-6; t += 0.1) yTicks.push(Number(t.toFixed(2)));

    let eqLine = "";
    if (b.human_equivalent && b.human_equivalent >= 1 && b.human_equivalent <= 3.05) {
      const y8 = sy(b.llm["8"][0]);
      const xEq = sx(b.human_equivalent);
      eqLine = `
        <line x1="${xEq.toFixed(1)}" y1="${y8.toFixed(1)}" x2="${sx(8).toFixed(1)}" y2="${y8.toFixed(1)}" stroke="#225780" stroke-width="1.3" stroke-dasharray="3 3" opacity="0.8"/>
        <circle cx="${xEq.toFixed(1)}" cy="${y8.toFixed(1)}" r="3.8" fill="#fff" stroke="#225780" stroke-width="2"/>
        <text x="${sx(8) - 4}" y="${(y8 - 8).toFixed(1)}" text-anchor="end" font-size="11.5" font-weight="700" fill="#173f5e">≈ ${b.human_equivalent.toFixed(1)} humans</text>
      `;
    }

    $("#scaling-subtitle").textContent = `${b.label} (${b.papers} papers) · Click any LLM point`;
    $("#scaling-chart").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Committee scaling curve">
        ${yTicks
          .map(
            (t) => `
          <line x1="${m.l}" y1="${sy(t).toFixed(1)}" x2="${W - m.r}" y2="${sy(t).toFixed(1)}" stroke="rgba(24,34,38,0.08)"/>
          <text x="${m.l - 7}" y="${(sy(t) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">${t.toFixed(2)}</text>`,
          )
          .join("")}
        ${[1, 2, 3, 4, 5, 6, 7, 8]
          .map(
            (i) =>
              `<text x="${sx(i).toFixed(1)}" y="${H - 20}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" font-weight="${i === k ? "700" : "400"}" fill="${i === k ? "#173f5e" : "#617076"}">${i}</text>`,
          )
          .join("")}
        <text x="${m.l + iw / 2}" y="${H - 3}" text-anchor="middle" font-size="11" fill="#617076">Reviewers in committee (k)</text>
        <path d="${band(humPts)}" fill="#1f6e58" fill-opacity="0.14"/>
        <path d="${band(llmPts)}" fill="#225780" fill-opacity="0.14"/>
        <polyline points="${poly(humPts)}" fill="none" stroke="#1f6e58" stroke-width="2.3" stroke-dasharray="5 3"/>
        <polyline points="${poly(llmPts)}" fill="none" stroke="#225780" stroke-width="2.5"/>
        ${eqLine}
        ${humPts
          .map(
            (p) =>
              `<rect x="${(sx(p.k) - 3.8).toFixed(1)}" y="${(sy(p.v[0]) - 3.8).toFixed(1)}" width="7.6" height="7.6" rx="1.5" fill="#fff" stroke="#1f6e58" stroke-width="2"/>`,
          )
          .join("")}
        ${llmPts
          .map(
            (p) =>
              `<circle class="k-dot" data-k="${p.k}" cx="${sx(p.k).toFixed(1)}" cy="${sy(p.v[0]).toFixed(1)}" r="${p.k === k ? 5.8 : 4}" fill="${p.k === k ? "#225780" : "#fff"}" stroke="#225780" stroke-width="2" style="cursor:pointer"/>`,
          )
          .join("")}
      </svg>
    `;

    $$(".k-dot", $("#scaling-chart")).forEach((dot) =>
      dot.addEventListener("click", () => {
        scaleState.k = Number(dot.dataset.k);
        renderScalingChart();
      }),
    );

    const llmK = b.llm[String(k)][0];
    const eraVenues = D.venues.filter((x) => x.era === scaleState.venue).map((x) => D.mechanics[x.key]);
    const hErr = b.errCorr ? b.errCorr.human_pairs[0] : mean(eraVenues.map((x) => x.human_err_corr[0]));
    const lErr = b.errCorr ? b.errCorr.llm_pairs[0] : mean(eraVenues.map((x) => x.llm_err_corr[0]));
    $("#scaling-note").innerHTML =
      `<strong>k = ${k} LLMs:</strong> <span class="num">r = ${llmK.toFixed(2)}</span> (vs. 3 humans: <span class="num">${b.human["3"][0].toFixed(2)}</span>). Pairwise error correlation is <strong style="color:var(--err-d)">${(lErr / hErr).toFixed(1)}× higher</strong> for LLMs (<span class="num">${lErr.toFixed(2)}</span> vs. <span class="num">${hErr.toFixed(2)}</span>).`;
  }

  function renderLeaderboard() {
    const v = scaleState.venue;
    const isEra = v === "2021-22" || v === "2023-25";
    const src = isEra && D.leaderboard.pooled?.[v] ? D.leaderboard.pooled[v] : D.leaderboard.venues[v];
    const humanVal = src.human;
    const rows = D.models.map((m) => ({ name: m.name, val: src.models[m.id] }));
    const label = v === "2021-22" ? "2021–22 pooled" : v === "2023-25" ? "2023–25 pooled" : v;
    $("#leaderboard-subtitle").textContent = `${label} (${src.papers} papers) · Held-out human correlation`;

    rows.sort((a, b) => b.val - a.val);
    const maxVal = Math.max(0.56, ...rows.map((r) => r.val), humanVal) + 0.04;
    const W = 460;
    const rowH = 29;
    const m = { t: 26, r: 42, b: 26, l: 126 };
    const H = m.t + rows.length * rowH + m.b;
    const iw = W - m.l - m.r;
    const sx = (val) => m.l + (val / maxVal) * iw;
    const hx = sx(humanVal);
    const hxLabel = Math.min(W - 54, Math.max(m.l + 44, hx));
    const humanRounded = Number(humanVal.toFixed(2));
    const beats = rows.filter((r) => Number(r.val.toFixed(2)) >= humanRounded).length;

    $("#leaderboard-chart").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Single-model accuracy leaderboard">
        ${[0, 0.2, 0.4, 0.6]
          .filter((t) => t <= maxVal)
          .map(
            (t) => `
          <line x1="${sx(t).toFixed(1)}" y1="${m.t - 4}" x2="${sx(t).toFixed(1)}" y2="${H - m.b}" stroke="rgba(24,34,38,0.07)"/>
          <text x="${sx(t).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">${t.toFixed(1)}</text>`,
          )
          .join("")}
        <line x1="${hx.toFixed(1)}" y1="${m.t - 5}" x2="${hx.toFixed(1)}" y2="${H - m.b}" stroke="#1f6e58" stroke-width="2" stroke-dasharray="4 3"/>
        <text x="${hxLabel.toFixed(1)}" y="${m.t - 10}" text-anchor="middle" font-size="11" font-weight="700" fill="#145140">1 human · ${humanVal.toFixed(2)}</text>
        ${rows
          .map((r, i) => {
            const y = m.t + i * rowH;
            const bw = Math.max(2, sx(r.val) - m.l);
            const atOrAbove = Number(r.val.toFixed(2)) >= humanRounded;
            const fill = i === 0 ? "#173f5e" : atOrAbove ? "#225780" : "#8ba5ba";
            return `
              <text x="${m.l - 9}" y="${y + 15}" text-anchor="end" font-size="12" font-weight="${i === 0 ? "700" : "500"}" fill="#182226">${esc(r.name)}</text>
              <rect x="${m.l}" y="${y + 4}" width="${bw.toFixed(1)}" height="16" rx="4" fill="${fill}"/>
              <text x="${(m.l + bw + 6).toFixed(1)}" y="${y + 15.5}" font-size="11" font-weight="600" font-family="JetBrains Mono, monospace" fill="#182226" paint-order="stroke" stroke="#ffffff" stroke-width="4" stroke-linejoin="round">${r.val.toFixed(2)}</text>
            `;
          })
          .join("")}
      </svg>
    `;

    $("#leaderboard-note").innerHTML =
      `<strong>${beats} of 8 models</strong> match or beat a single human reviewer (<span class="num">${humanVal.toFixed(2)}</span>)—led by <strong>${esc(rows[0].name)}</strong> (<span class="num">${rows[0].val.toFixed(2)}</span>). The panel's shortfall comes from shared error, not weak individual models.`;
  }

  function renderBlindSpots() {
    const v = scaleState.venue;
    const isEra = v === "2021-22" || v === "2023-25";
    const colors = {
      "ICLR 2021": "#6b5ca5",
      "ICLR 2022": "#1f6e58",
      "NeurIPS 2022": "#b36617",
      "NeurIPS 2023": "#3a7ca5",
      "ICLR 2025": "#173f5e",
      "ICML 2025": "#72a8cf",
    };

    const W = 512;
    const H = 248;
    const m = { t: 14, r: 120, b: 38, l: 42 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const sx = (k) => m.l + ((k - 1) / 7) * iw;
    const sy = (pct) => m.t + (1 - pct / 85) * ih;
    const venueActive = (vk) => (isEra ? D.venues.find((x) => x.key === vk)?.era === v : vk === v);

    const activeLabels = D.venues
      .filter((vo) => venueActive(vo.key))
      .map((vo) => ({
        vk: vo.key,
        rawY: sy(D.miss_curves[vo.key].curve[7][0]),
        y: sy(D.miss_curves[vo.key].curve[7][0]),
        val: Math.round(D.miss_curves[vo.key].curve[7][0]),
      }))
      .sort((a, b) => a.rawY - b.rawY);
    for (let i = 1; i < activeLabels.length; i++) {
      if (activeLabels[i].y - activeLabels[i - 1].y < 14) activeLabels[i].y = activeLabels[i - 1].y + 14;
    }
    const lblMap = Object.fromEntries(activeLabels.map((l) => [l.vk, l]));

    const paths = D.venues
      .map((vo) => {
        const vk = vo.key;
        const pts = D.miss_curves[vk].curve.map((c, idx) => `${sx(idx + 1).toFixed(1)},${sy(c[0]).toFixed(1)}`).join(" ");
        const act = venueActive(vk);
        const lastY = sy(D.miss_curves[vk].curve[7][0]);
        const lbl = lblMap[vk];
        const shortName = vk.replace("NeurIPS 20", "NeurIPS '");
        return `
          <polyline points="${pts}" fill="none" stroke="${colors[vk]}" stroke-width="${act ? 2.4 : 1.4}" opacity="${act ? 1 : 0.24}" ${vo.era === "2023-25" ? 'stroke-dasharray="5 3"' : ""}/>
          <circle cx="${sx(8).toFixed(1)}" cy="${lastY.toFixed(1)}" r="${act ? 3.3 : 2.1}" fill="${colors[vk]}" opacity="${act ? 1 : 0.3}"/>
          ${lbl ? `<text x="${sx(8) + 8}" y="${(lbl.y + 3.5).toFixed(1)}" font-size="10.5" font-weight="650" fill="${colors[vk]}">${shortName} (${lbl.val}%)</text>` : ""}
        `;
      })
      .join("");

    const humPts = D.human_miss_curve.map((val, idx) => `${sx(idx + 1).toFixed(1)},${sy(val).toFixed(1)}`).join(" ");

    $("#miss-chart").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weaknesses missed by pooled reviews">
        ${[0, 20, 40, 60, 80]
          .map(
            (t) => `
          <line x1="${m.l}" y1="${sy(t).toFixed(1)}" x2="${W - m.r}" y2="${sy(t).toFixed(1)}" stroke="rgba(24,34,38,0.08)"/>
          <text x="${m.l - 7}" y="${(sy(t) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">${t}%</text>`,
          )
          .join("")}
        ${[1, 2, 3, 4, 5, 6, 7, 8]
          .map(
            (i) =>
              `<text x="${sx(i).toFixed(1)}" y="${H - 18}" text-anchor="middle" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">${i}</text>`,
          )
          .join("")}
        <text x="${m.l + iw / 2}" y="${H - 3}" text-anchor="middle" font-size="10.5" fill="#617076">Reviews pooled (k)</text>
        <polyline points="${humPts}" fill="none" stroke="#617076" stroke-width="1.9"/>
        ${D.human_miss_curve
          .map(
            (val, idx) =>
              `<rect x="${(sx(idx + 1) - 3.3).toFixed(1)}" y="${(sy(val) - 3.3).toFixed(1)}" width="6.6" height="6.6" fill="#fff" stroke="#617076" stroke-width="1.7"/>`,
          )
          .join("")}
        <text x="${sx(4) + 7}" y="${sy(2).toFixed(1)}" font-size="10.2" font-weight="600" fill="#617076">Humans (0% at 4, own reviews)</text>
        ${paths}
      </svg>
    `;

    // Compact summary for selected era/venue (replaces 6 stacked bars)
    const activeKeys = D.venues.filter((vo) => venueActive(vo.key)).map((vo) => vo.key);
    const miss8 = mean(activeKeys.map((k) => D.miss_curves[k].curve[7][0]));
    const rigor = mean(activeKeys.map((k) => D.missed_by_kind[k].rigor_share_of_missed[0] * 100));
    const subst = mean(activeKeys.map((k) => D.missed_by_kind[k].substantive_share_of_missed[0] * 100));
    const otherSub = Math.max(0, subst - rigor);
    const pres = Math.max(0, 100 - subst);

    $("#rigor-summary").innerHTML = `
      <div class="bs-big">${Math.round(miss8)}%</div>
      <div class="bs-label">Missed by all 8 LLMs (${esc(v.replace("-", "–"))})</div>
      <div class="rigor-track">
        <div class="rigor-seg-rigor" style="width:${rigor.toFixed(1)}%"></div>
        <div class="rigor-seg-other" style="width:${otherSub.toFixed(1)}%"></div>
        <div class="rigor-seg-pres" style="width:${pres.toFixed(1)}%"></div>
      </div>
      <div class="rigor-legend">
        <span><i style="background:var(--err)"></i><strong>${Math.round(rigor)}%</strong> core rigor (soundness / experiments)</span>
        <span><i style="background:#d78b59"></i><strong>${Math.round(otherSub)}%</strong> other substantive flaws</span>
        <span><i style="background:#c7d1d8"></i><strong>${Math.round(pres)}%</strong> presentation issues</span>
      </div>
      <p class="card-footnote" style="margin-top:10px">
        Even 24 LLM reviews still miss 31% of a held-out human reviewer's weaknesses (ICLR 2022).
      </p>
    `;
  }

  $$("#era-pills button").forEach((b) =>
    b.addEventListener("click", () => {
      scaleState.venue = b.dataset.venue;
      renderWhereFail();
    }),
  );
  $("#venue-select").addEventListener("change", (e) => {
    if (e.target.value) {
      scaleState.venue = e.target.value;
      renderWhereFail();
    }
  });
  $$("#predisc-pills button").forEach((b) =>
    b.addEventListener("click", () => {
      scaleState.ratingMode = b.dataset.ratingMode;
      renderWhereFail();
    }),
  );

  $$("[data-mech-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      scaleState.mechTab = b.dataset.mechTab;
      $$("[data-mech-tab]").forEach((x) =>
        x.setAttribute("aria-pressed", x.dataset.mechTab === scaleState.mechTab ? "true" : "false"),
      );
      $("#mech-blindspots").hidden = scaleState.mechTab !== "blindspots";
      $("#mech-ceiling").hidden = scaleState.mechTab !== "ceiling";
      const mechFig = $("#mech-fig-btn");
      if (mechFig) mechFig.hidden = scaleState.mechTab !== "blindspots";
    }),
  );

  renderWhereFail();

  /* --- Ceiling Simulator --- */
  const simKInput = $("#sim-k");
  const simRhoInput = $("#sim-rho");

  function renderCeiling() {
    const k = Number(simKInput.value);
    const rhoE = Number(simRhoInput.value);
    $("#sim-k-val").textContent = `${k} ${k === 1 ? "reviewer" : "reviewers"}`;
    $("#sim-rho-val").textContent = rhoE.toFixed(2);

    const r1 = 0.58;
    const snr = (r1 * r1) / (1 - r1 * r1);
    const corrAt = (kk) => Math.sqrt(snr / (snr + rhoE + (1 - rhoE) / kk));
    const ceiling = Math.sqrt(snr / (snr + rhoE));
    const curR = corrAt(k);
    const r8 = corrAt(8);
    const totalErr = rhoE + (1 - rhoE) / k;
    const sharedPct = rhoE * 100;
    const idioPct = ((1 - rhoE) / k) * 100;

    $("#sim-decomp").innerHTML = `
      <svg viewBox="0 0 360 132" role="img" aria-label="Panel error variance decomposition">
        <text x="0" y="13" font-size="11.5" font-weight="600" fill="#182226">Committee of k = ${k} (${(totalErr * 100).toFixed(0)}% of V remains)</text>
        <rect x="0" y="22" width="350" height="28" rx="6" fill="#f1efe8"/>
        <rect x="0" y="22" width="${(sharedPct * 3.5).toFixed(1)}" height="28" rx="6" fill="#b94438"/>
        <rect x="${(sharedPct * 3.5).toFixed(1)}" y="22" width="${Math.max(1.5, idioPct * 3.5).toFixed(1)}" height="28" rx="4" fill="#225780"/>
        <rect x="0" y="68" width="10" height="10" rx="2.5" fill="#b94438"/>
        <text x="16" y="77" font-size="11.5" fill="#3b484d">Shared floor C (${sharedPct.toFixed(0)}% of V · immovable)</text>
        <rect x="0" y="88" width="10" height="10" rx="2.5" fill="#225780"/>
        <text x="16" y="97" font-size="11.5" fill="#3b484d">Idiosyncratic (V−C)/k (${idioPct.toFixed(1)}% of V · shrinks as 1/k)</text>
      </svg>
    `;

    const W = 450;
    const H = 162;
    const m = { t: 24, r: 18, b: 26, l: 38 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const sx = (kk) => m.l + ((kk - 1) / 49) * iw;
    const sy = (val) => m.t + (1 - (val - 0.45) / 0.55) * ih;
    const pts = [];
    for (let i = 1; i <= 50; i++) pts.push(`${sx(i).toFixed(1)},${sy(corrAt(i)).toFixed(1)}`);

    $("#sim-curve").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Asymptotic correlation ceiling vs. mean human rating">
        <text x="${m.l}" y="12" font-size="10.5" font-weight="600" fill="#3b484d">Corr. with mean human rating (r₁ = 0.58)</text>
        ${[0.5, 0.7, 0.9]
          .map(
            (t) => `
          <line x1="${m.l}" y1="${sy(t).toFixed(1)}" x2="${W - m.r}" y2="${sy(t).toFixed(1)}" stroke="rgba(24,34,38,0.07)"/>
          <text x="${m.l - 6}" y="${(sy(t) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">${t.toFixed(1)}</text>`,
          )
          .join("")}
        ${[1, 8, 25, 50]
          .map(
            (t) =>
              `<text x="${sx(t).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">k=${t}</text>`,
          )
          .join("")}
        <line x1="${m.l}" y1="${sy(ceiling).toFixed(1)}" x2="${W - m.r}" y2="${sy(ceiling).toFixed(1)}" stroke="#b94438" stroke-width="1.7" stroke-dasharray="4 3"/>
        <text x="${W - m.r - 4}" y="${(sy(ceiling) - 5).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace" fill="#8f3026">k→∞ ceiling = ${ceiling.toFixed(2)}</text>
        <polyline points="${pts.join(" ")}" fill="none" stroke="#225780" stroke-width="2.4"/>
        <circle cx="${sx(k).toFixed(1)}" cy="${sy(curR).toFixed(1)}" r="5" fill="#225780" stroke="#fff" stroke-width="2"/>
      </svg>
    `;

    $("#sim-callout").innerHTML =
      `At <strong>ρ<sub>e</sub> = ${rhoE.toFixed(2)}</strong>, shared error already makes up <strong>${((rhoE / totalErr) * 100).toFixed(0)}%</strong> of panel error at k = ${k}. Scaling from 8 to ∞ adds only <span class="num">+${(ceiling - r8).toFixed(3)}</span> (correlation with mean human score, matching Paper Table 11).`;
  }

  simKInput?.addEventListener("input", renderCeiling);
  simRhoInput?.addEventListener("input", renderCeiling);
  $$("[data-sim-preset]").forEach((b) =>
    b.addEventListener("click", () => {
      const p = b.dataset.simPreset;
      simKInput.value = p === "human" ? 3 : 8;
      simRhoInput.value = p === "human" ? 0.19 : p === "llm" ? 0.51 : 0.72;
      renderCeiling();
    }),
  );
  renderCeiling();

  /* =========================================================================
     3. §2 Case Study Walkthrough (at-a-glance 4-stage strip + 1 concise note)
     ========================================================================= */
  const traceState = {
    mode: "case",
    caseStep: 0,
    caseChairId: "claude-sonnet-5",
  };
  const CASE_MODEL_ORDER = [
    "gpt-5.6-terra",
    "deepseek-v4-flash-0731",
    "glm-5.2",
    "qwen3.8-2.4t-a95b",
    "grok-4.7",
    "kimi-k3",
    "gemini-3.1-pro",
    "claude-sonnet-5",
  ];
  const FEATURED_CHAIRS = ["claude-sonnet-5", "gemini-3.1-pro", "gpt-5.6-terra"];

  const scoreDot = (val, { circle = false, moved = false, title = "" } = {}) =>
    `<span class="dot-badge ${val >= 6 ? "acc" : "rej"} ${circle ? "circle" : ""} ${moved ? "moved" : ""}"${title ? ` title="${esc(title)}"` : ""}>${val}</span>`;

  const acDot = (dec, { circle = false, title = "" } = {}) =>
    `<span class="dot-badge ${dec === "accept" ? "acc" : "rej"} ${circle ? "circle" : ""}"${title ? ` title="${esc(title)}"` : ""}>${dec === "accept" ? "A" : "R"}</span>`;

  function clipShort(text, max = 210) {
    const clean = (text || "").replace(/\s+/g, " ").trim();
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max);
    const p = cut.lastIndexOf(". ");
    return p > 90 ? cut.slice(0, p + 1) : cut.replace(/[,;:\s]+$/, "") + "…";
  }

  function renderTrace() {
    $$("[data-trace-mode]").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.traceMode === traceState.mode ? "true" : "false"),
    );
    const figBtn = $("#case-fig-btn");
    if (figBtn) figBtn.hidden = traceState.mode !== "case";
    const host = $("#trace-body");
    if (traceState.mode === "case") renderCaseStudy(host);
    else renderSelfReview(host);
  }

  function renderCaseStudy(host) {
    const cs = D.case_study;
    const step = traceState.caseStep;
    const s1 = cs.scores.independent;
    const sReb = cs.scores.rebuttal;
    const sDisc = cs.scores.discussion;

    const hDots = [3, 3, 6, 8].map((v) => scoreDot(v, { circle: true })).join("");
    const l1 = CASE_MODEL_ORDER.map((id) => scoreDot(s1[id], { title: `${modelName(id)}: ${s1[id]}` })).join("");
    const lReb = CASE_MODEL_ORDER.map((id) => scoreDot(sReb[id], { title: `${modelName(id)}: ${sReb[id]}` })).join("");
    const lDisc = CASE_MODEL_ORDER.map((id) =>
      scoreDot(sDisc[id], { moved: sDisc[id] !== s1[id], title: `${modelName(id)}: ${s1[id]} → ${sDisc[id]}` }),
    ).join("");
    const hAc = D.chairs.map((c) => acDot(cs.area_chair.H0.decisions[c.id], { title: `${c.name}: ${cs.area_chair.H0.decisions[c.id]}` })).join("");
    const pAc = D.chairs.map((c) => acDot(cs.area_chair.P0.decisions[c.id], { title: `${c.name}: ${cs.area_chair.P0.decisions[c.id]}` })).join("");

    const cols = [
      {
        title: "Independent",
        humanHtml: hDots,
        llmHtml: l1,
        note: "7/8 LLMs lean accept; all 8 miss 10 of 15 human flaws.",
        tag: "Shared blind spots",
      },
      {
        title: "Rebuttal",
        humanHtml: hDots,
        llmHtml: lReb,
        note: "Human Reviewer 2 replies and keeps a 3; zero LLMs move.",
        tag: "0 / 8 moved",
      },
      {
        title: "Discussion",
        humanHtml: hDots,
        llmHtml: lDisc,
        note: "Outliers pull inward (5→6, 8→6, 8→6) so all 8 give 6.",
        tag: "All 8 give 6",
      },
      {
        title: "Area chair",
        humanHtml: `${acDot("reject", { circle: true })}<span class="muted-sm" style="margin-left:4px">Rejects</span>`,
        llmHtml: `<div style="display:grid;gap:5px">
          <div><span style="font-size:10.5px;color:var(--muted)">Human reviews (4/9 A):</span><div class="mini-dots is-chairs">${hAc}</div></div>
          <div><span style="font-size:10.5px;color:var(--err-d);font-weight:600">Panel reviews (9/9 A):</span><div class="mini-dots is-chairs">${pAc}</div></div>
        </div>`,
        note: "Majority reject on human reviews; all 9 accept on panel reviews.",
        tag: "9 / 9 false accept",
      },
    ];

    let detail = "";
    if (step === 0) {
      const missed = cs.weaknesses.filter((w) => w.panel_raising === 0 && w.text).slice(0, 2);
      detail = `
        <div class="walk-detail">
          <div class="walk-detail-head">
            <strong>Examples of flaws missed by all 8 LLMs</strong>
            <span class="tag-pill tag-err">10 of 15 missed</span>
          </div>
          ${missed
            .map(
              (w) =>
                `<div class="quote-line"><strong>${w.raisers} ${w.raisers === 1 ? "human" : "humans"} · 0 LLMs:</strong> “${esc(w.text)}”</div>`,
            )
            .join("")}
        </div>`;
    } else if (step === 1) {
      detail = `
        <div class="walk-detail">
          <div class="walk-detail-head">
            <strong>After author rebuttal: human reviewer vs. LLM panel</strong>
            <span class="tag-pill">0 / 8 LLMs changed</span>
          </div>
          <div class="quote-line is-human">
            <strong>Human Reviewer 2 (kept 3):</strong> “${esc(clipShort(cs.human.rebuttal_excerpt, 240))}”
          </div>
        </div>`;
    } else if (step === 2) {
      detail = `
        <div class="walk-detail">
          <div class="walk-detail-head">
            <strong>Even with restrictions, the panel stays positive</strong>
            <span class="tag-pill tag-err">Conformity persists</span>
          </div>
          Hiding peer scores still leaves <strong>8/8 giving 6</strong>. Hiding verdicts or prompting
          independence still leaves <strong>7/8 leaning accept</strong>, and injecting 3 missed human
          weaknesses still leaves <strong>5/8 leaning accept</strong>.
        </div>`;
    } else {
      const cid = traceState.caseChairId;
      detail = `
        <div class="walk-detail">
          <div class="walk-detail-head">
            <strong>Same LLM area chair on two sets of reviews</strong>
            <div class="seg seg-compact" role="group" aria-label="Choose area chair">
              ${FEATURED_CHAIRS.map(
                (id) =>
                  `<button type="button" data-case-chair="${id}" aria-pressed="${id === cid ? "true" : "false"}">${esc(chairName(id))}</button>`,
              ).join("")}
            </div>
          </div>
          <div class="ac-pair">
            <div class="ac-mini">
              <div class="ac-mini-head"><span>Human reviews</span><span class="tag-pill tag-slate">REJECT · matches venue</span></div>
              “${esc(cs.area_chair.H0.excerpts[cid])}”
            </div>
            <div class="ac-mini" style="border-color:rgba(185,68,56,0.28)">
              <div class="ac-mini-head"><span>Panel reviews</span><span class="tag-pill tag-err">ACCEPT · false accept</span></div>
              “${esc(cs.area_chair.P0.excerpts[cid])}”
            </div>
          </div>
        </div>`;
    }

    host.innerHTML = `
      <div class="walk-grid">
        ${cols
          .map(
            (c, i) => `
          <button type="button" class="walk-col" data-case-step="${i}" aria-pressed="${step === i ? "true" : "false"}">
            <div class="walk-col-head"><span class="walk-step-num">${i + 1}</span><span>${esc(c.title)}</span></div>
            <div><div class="walk-row-label">Humans</div><div class="mini-dots" style="align-items:center">${c.humanHtml}</div></div>
            <div><div class="walk-row-label">${i === 3 ? "9 LLM chairs" : "8 LLMs"}</div>${i === 3 ? c.llmHtml : `<div class="mini-dots">${c.llmHtml}</div>`}</div>
            <p class="walk-note">${esc(c.note)}</p>
            <div class="walk-tag">${esc(c.tag)}</div>
          </button>`,
          )
          .join("")}
      </div>
      <div class="walk-legend">
        <div class="walk-legend-items">
          <span><span class="dot-badge circle acc" style="width:15px;height:15px;font-size:9px">6</span> Human</span>
          <span><span class="dot-badge acc" style="width:15px;height:15px;font-size:9px">6</span> LLM</span>
          <span><span class="dot-badge acc" style="width:13px;height:13px"></span> ≥6 / Accept</span>
          <span><span class="dot-badge rej" style="width:13px;height:13px"></span> ≤5 / Reject</span>
          <span><span class="dot-badge acc moved" style="width:13px;height:13px"></span> Moved</span>
        </div>
        <span>Click any stage for evidence</span>
      </div>
      ${detail}
    `;

    $$("[data-case-step]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.caseStep = Number(b.dataset.caseStep);
        renderTrace();
      }),
    );
    $$("[data-case-chair]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.caseChairId = b.dataset.caseChair;
        renderTrace();
      }),
    );
  }

  function renderSelfReview(host) {
    const sr = D.self_review;
    const r1 = CASE_MODEL_ORDER.map((id) => scoreDot(sr.scores[id].first, { title: `${modelName(id)}: ${sr.scores[id].first}` })).join("");
    const r2 = CASE_MODEL_ORDER.map((id) =>
      scoreDot(sr.scores[id].discussion, { moved: sr.scores[id].discussion !== sr.scores[id].first, title: `${modelName(id)}: ${sr.scores[id].first} → ${sr.scores[id].discussion}` }),
    ).join("");
    const ac = D.chairs.map((c) => acDot(sr.chairs[c.id], { title: `${c.name}: ${sr.chairs[c.id]}` })).join("");

    host.innerHTML = `
      <div class="walk-grid is-three">
        <div class="walk-col" style="cursor:default">
          <div class="walk-col-head"><span class="walk-step-num">1</span><span>Independent review</span></div>
          <div><div class="walk-row-label">8 LLMs (SD ${sr.score_sd.first.toFixed(2)})</div><div class="mini-dots">${r1}</div></div>
          <p class="walk-note">Six models score our draft 8; two give 6.</p>
        </div>
        <div class="walk-col" style="cursor:default">
          <div class="walk-col-head"><span class="walk-step-num">2</span><span>After discussion</span></div>
          <div><div class="walk-row-label">8 LLMs (SD ${sr.score_sd.discussion.toFixed(2)})</div><div class="mini-dots">${r2}</div></div>
          <p class="walk-note">Both 6s move to 8, collapsing score spread to zero.</p>
          <div class="walk-tag">Unanimous 8</div>
        </div>
        <div class="walk-col" style="cursor:default">
          <div class="walk-col-head"><span class="walk-step-num">3</span><span>9 LLM Area chairs</span></div>
          <div><div class="walk-row-label">8/9 Accept · 1/9 Reject</div><div class="mini-dots">${ac}</div></div>
          <p class="walk-note">Eight accept; only GPT-5.6 Luna rejects.</p>
        </div>
      </div>
      <div class="walk-detail">
        <ul class="echo-bullets">
          <li><strong>8/8 models</strong> flag that human ratings are an imperfect reference, and <strong>7/8</strong> question the LLM judge.</li>
          <li>Only <strong>3/8 first reviews</strong> catch a co-author evaluation-design concern—and all 8 still score the draft 8 after discussion.</li>
        </ul>
        <details class="self-details">
          <summary>Why did GPT-5.6 Luna reject our draft?</summary>
          <div>“${esc(sr.chair_excerpts["gpt-5.6-luna"])}”</div>
        </details>
      </div>
    `;
  }

  $$("[data-trace-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      traceState.mode = b.dataset.traceMode;
      renderTrace();
    }),
  );
  renderTrace();

  /* =========================================================================
     4. §3 Tested Fixes (6 headline fixes + full discussion baseline)
     ========================================================================= */
  const FIXES = [
    {
      id: "families",
      group: "Who sits on the panel",
      cls: "",
      name: "More model families (8 vs. 4)",
      scope: "2023–25 venues · compared against 4-family panel",
      aimStatus: "no",
      aim: "No",
      scoreStatus: "yes",
      score: "Yes (via strength)",
      kind: "group",
      groupKey: "families",
      verdict:
        "Raises score correlation by +0.04, but error correlation rises (+0.05 to +0.07). The four strongest models alone match all eight—gains come from model strength, not independence.",
    },
    {
      id: "roles",
      group: "Who sits on the panel",
      cls: "",
      name: "Specialized reviewer roles",
      scope: "Pooled 2021–25 · vs. plain revision (17%) & full fix (64%)",
      aimStatus: "partly",
      aim: "Partly",
      scoreStatus: "no",
      score: "No",
      kind: "pooled",
      pooledArm: "roles",
      verdict:
        "Trims missed weaknesses by 2–4 points on 2021–22 venues, but lowers scores on 79% of papers and degrades 2023–25 score correlation (−0.04).",
    },
    {
      id: "notes",
      group: "What reviewers read",
      cls: "g-amber",
      name: "Show 3 missed weaknesses",
      scope: "Pooled 2021–25 · vs. plain revision (17%) & full fix (64%)",
      aimStatus: "yes",
      aim: "Yes",
      scoreStatus: "partly",
      score: "Slightly",
      kind: "pooled",
      pooledArm: "notes",
      verdict:
        "Reviewers genuinely write 56–66% of valid missed flaws into their critiques (vs. 9–14% for decoys), yet score correlation stays flat (0.00 pooled).",
    },
    {
      id: "discussion",
      group: "How reviewers interact",
      cls: "g-err",
      name: "Full peer discussion (baseline)",
      scope: "Pooled 2021–25 · Stage 3 baseline vs. plain revision & full fix",
      aimStatus: "no",
      aim: "Baseline",
      scoreStatus: "no",
      score: "No",
      kind: "pooled",
      pooledArm: "discussion",
      verdict:
        "Halves score spread and boosts pairwise error correlation by +0.25 pooled while lowering accuracy—conformity without correction.",
    },
    {
      id: "restricted",
      group: "How reviewers interact",
      cls: "g-err",
      name: "Restricted discussion (hidden verdicts)",
      scope: "Pooled 2021–25 · vs. plain revision (17%) & full fix (64%)",
      aimStatus: "partly",
      aim: "Partly",
      scoreStatus: "no",
      score: "No",
      kind: "pooled",
      pooledArm: "discussion_masked",
      verdict:
        "Masking peer scores and verdicts removes only 1/3–1/2 of the error-correlation surge (+0.14 to +0.17 across all three restrictions) and drops scores on 86% of papers.",
    },
    {
      id: "no_discussion",
      group: "How reviewers interact",
      cls: "g-err",
      name: "Skip discussion",
      scope: "2023–25 venues · compared against full peer discussion",
      aimStatus: "yes",
      aim: "Yes",
      scoreStatus: "yes",
      score: "Preserves Stage 1",
      kind: "nodisc",
      verdict:
        "Keeping initial independent reviews is the only interaction design that avoids the +0.24 to +0.27 conformity spike and accuracy drop.",
    },
    {
      id: "human_chairs",
      group: "Who decides",
      cls: "g-human",
      name: "Give chairs human reviews",
      scope: "Pooled 2021–25 · 9 LLM area chairs on human vs. panel reviews",
      aimStatus: "partly",
      aim: "Partly",
      scoreStatus: "na",
      score: "N/A",
      kind: "chairs",
      verdict:
        "Cuts unanimous 9-chair errors roughly in half (11.2% → 5.8% pooled), yet all nine LLM chairs still err together on 2–13% of papers.",
    },
  ];

  let activeFix = "notes";

  function meterSigned(label, val, ci, minV, maxV, higherBetter, fullFixVal = null) {
    const zPct = ((0 - minV) / (maxV - minV)) * 100;
    const vPct = ((Math.max(minV, Math.min(maxV, val)) - minV) / (maxV - minV)) * 100;
    const sig = ci ? ci[0] > 0 || ci[1] < 0 : Math.abs(val) >= 0.015;
    const good = sig && (higherBetter ? val > 0 : val < 0);
    const bad = sig && (higherBetter ? val < 0 : val > 0);
    const fill = good ? "var(--human)" : bad ? "var(--err)" : "var(--llm)";
    const ffPct = fullFixVal !== null ? Math.max(2, Math.min(98, ((fullFixVal - minV) / (maxV - minV)) * 100)) : null;

    return `
      <div class="meter-row">
        <div class="meter-head">
          <span>${esc(label)}</span>
          <span class="meter-val ${good ? "good" : bad ? "bad" : "flat"}">${fmtSigned(val, 2)}${sig ? "*" : ""}</span>
        </div>
        <div class="meter-track">
          <div class="meter-marker plain" style="left:${zPct.toFixed(1)}%"></div>
          ${ffPct !== null ? `<div class="meter-marker fullfix" style="left:${ffPct.toFixed(1)}%"></div>` : ""}
          <div class="meter-fill" style="left:${Math.min(zPct, vPct).toFixed(1)}%;width:${Math.max(1.2, Math.abs(vPct - zPct)).toFixed(1)}%;background:${fill}"></div>
        </div>
        <div class="meter-axis meter-axis-rel">
          <span>${fmtSigned(minV, 2)}</span>
          <span class="axis-zero" style="left:${zPct.toFixed(1)}%">0</span>
          <span>${fmtSigned(maxV, 2)}</span>
        </div>
      </div>
    `;
  }

  function renderFixes() {
    const groups = [
      { label: "Who sits on the panel", cls: "" },
      { label: "What reviewers read", cls: "g-amber" },
      { label: "How reviewers interact", cls: "g-err" },
      { label: "Who decides", cls: "g-human" },
    ];
    $("#remedy-selector").innerHTML = groups
      .map(
        (g) => `
      <div>
        <div class="lab-group-label ${g.cls}">${esc(g.label)}</div>
        <div class="lab-radio-list">
          ${FIXES.filter((f) => f.group === g.label)
            .map(
              (f) =>
                `<button type="button" role="radio" class="lab-radio" data-fix-id="${f.id}" aria-checked="${
                  activeFix === f.id ? "true" : "false"
                }"><span class="radio-dot" aria-hidden="true"></span><span>${esc(f.name)}</span></button>`,
            )
            .join("")}
        </div>
      </div>`,
      )
      .join("");

    $$("[data-fix-id]").forEach((b) =>
      b.addEventListener("click", () => {
        activeFix = b.dataset.fixId;
        renderFixes();
      }),
    );

    const f = FIXES.find((x) => x.id === activeFix) || FIXES[2];
    let meters = "";

    if (f.kind === "pooled") {
      const p = D.remedies_pooled[f.pooledArm];
      const plainFell = D.remedies_pooled.second_look.share_fell * 100;
      const fullFell = D.share_overrated * 100;
      const fellPct = p.share_fell * 100;
      meters = `
        <div class="meter-row">
          <div class="meter-head">
            <span>Papers whose score fell</span>
            <span class="meter-val ${fellPct > 70 ? "bad" : "flat"}">${fellPct.toFixed(0)}%</span>
          </div>
          <div class="meter-track">
            <div class="meter-marker plain" style="left:${plainFell.toFixed(1)}%"></div>
            <div class="meter-marker fullfix" style="left:${fullFell.toFixed(1)}%"></div>
            <div class="meter-fill" style="left:0;width:${fellPct.toFixed(1)}%;background:${fellPct > 70 ? "var(--llm)" : "var(--amber)"}"></div>
          </div>
          <div class="meter-axis"><span>0%</span><span>solid = plain (${plainFell.toFixed(0)}%) · dotted = full fix (${fullFell.toFixed(0)}%)</span><span>100%</span></div>
        </div>
        ${meterSigned("Change in score correlation with humans", p.rank_change, p.rank_change_ci, -0.12, 0.38, true, 1 - p.rank_first)}
        ${meterSigned("Change in pairwise error correlation among LLMs", p.errcorr_change, p.errcorr_change_ci, -0.5, 0.32, false, -p.errcorr_first)}
      `;
    } else if (f.kind === "group") {
      const g = D.remedies_by_group[f.groupKey]["2023-25"];
      meters = `
        ${meterSigned("Panel error (1–10 scale, lower is better)", g.panel_error.change, g.panel_error.ci, -0.4, 0.2, false)}
        ${meterSigned("Score correlation with humans (higher is better)", g.score_corr.change, g.score_corr.ci, -0.1, 0.1, true)}
        ${meterSigned("Pairwise error correlation (lower is better)", g.error_corr.change, g.error_corr.ci, -0.1, 0.2, false)}
      `;
    } else if (f.kind === "nodisc") {
      const d = D.remedies_by_group.discussion["2023-25"];
      meters = `
        ${meterSigned("Score correlation preserved vs. discussion", -d.score_corr.change, [-d.score_corr.ci[1], -d.score_corr.ci[0]], -0.1, 0.1, true)}
        ${meterSigned("Error-correlation surge avoided", -d.error_corr.change, [-d.error_corr.ci[1], -d.error_corr.ci[0]], -0.35, 0.35, false)}
      `;
    } else {
      const pooled = D.ac_pooled;
      const pctW = (v) => Math.min(100, (v / 0.2) * 100).toFixed(1);
      meters = `
        <div class="meter-row">
          <div class="meter-head"><span>All 9 chairs wrong — Panel reviews</span><span class="meter-val bad">${(pooled.panel_wrong * 100).toFixed(1)}%</span></div>
          <div class="meter-track"><div class="meter-fill" style="left:0;width:${pctW(pooled.panel_wrong)}%;background:var(--err)"></div></div>
          <div class="meter-axis"><span>0%</span><span>10%</span><span>20% of papers</span></div>
        </div>
        <div class="meter-row">
          <div class="meter-head"><span>All 9 chairs wrong — Human reviews</span><span class="meter-val good">${(pooled.human_wrong * 100).toFixed(1)}%</span></div>
          <div class="meter-track"><div class="meter-fill" style="left:0;width:${pctW(pooled.human_wrong)}%;background:var(--human)"></div></div>
          <div class="meter-axis"><span>0%</span><span>10%</span><span>20% of papers</span></div>
        </div>
      `;
    }

    $("#remedy-stage").innerHTML = `
      <div class="lab-scope">${esc(f.scope)}</div>
      <div class="lab-meters">${meters}</div>
      <div class="lab-verdict-box">
        <div class="diag-badges">
          <strong style="font-size:14px;margin-right:4px">${esc(f.name)}</strong>
          <span class="status-pill ${f.aimStatus}">Aim met: ${esc(f.aim)}</span>
          <span class="status-pill ${f.scoreStatus}">Scores better: ${esc(f.score)}</span>
        </div>
        <p class="diag-text">${esc(f.verdict)}</p>
      </div>
    `;
  }
  if ($("#remedy-selector") && $("#remedy-stage")) {
    renderFixes();
  }

  /* =========================================================================
     5. Lightbox & BibTeX Copy
     ========================================================================= */
  const viewer = $("#figure-viewer");
  const viewport = $("#figure-viewport");
  const figureImage = $("#figure-image");
  let trigger = null;
  let ratio = 1.6;
  let fittedWidth = 800;
  let scale = 1;

  function setScale(next, resetPos = false) {
    const prevW = figureImage.getBoundingClientRect().width || fittedWidth;
    const cx = (viewport.scrollLeft + viewport.clientWidth / 2) / prevW;
    const cy = (viewport.scrollTop + viewport.clientHeight / 2) / (prevW / ratio);
    scale = Math.max(0.5, Math.min(4, next));
    const width = fittedWidth * scale;
    figureImage.style.width = `${width}px`;
    $("#figure-scale").value = `${Math.round(scale * 100)}%`;
    $("#figure-smaller").disabled = scale <= 0.5;
    $("#figure-larger").disabled = scale >= 4;
    viewport.scrollLeft = resetPos ? 0 : cx * width - viewport.clientWidth / 2;
    viewport.scrollTop = resetPos ? 0 : (cy * width) / ratio - viewport.clientHeight / 2;
  }

  function fitFigure() {
    fittedWidth = Math.min(Math.max(300, viewport.clientWidth - 32), Math.max(240, (viewport.clientHeight - 32) * ratio));
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-figure]");
    if (!btn) return;
    if (!viewer?.showModal) {
      window.open(btn.dataset.figure, "_blank", "noopener");
      return;
    }
    trigger = btn;
    $("#figure-viewer-title").textContent = btn.dataset.title || "Paper figure";
    figureImage.onload = () => {
      if (figureImage.naturalWidth && figureImage.naturalHeight) {
        ratio = figureImage.naturalWidth / figureImage.naturalHeight;
      }
      fitFigure();
      setScale(window.innerWidth <= 700 ? Math.min(3.5, 960 / fittedWidth) : 1, true);
    };
    figureImage.src = btn.dataset.figure;
    figureImage.alt = btn.dataset.title || "Paper figure";
    viewer.showModal();
    document.body.classList.add("viewer-open");
    fitFigure();
    setScale(1, true);
  });

  $("#figure-close")?.addEventListener("click", () => viewer.close());
  $("#figure-smaller")?.addEventListener("click", () => setScale(scale / 1.35));
  $("#figure-larger")?.addEventListener("click", () => setScale(scale * 1.35));
  $("#figure-fit")?.addEventListener("click", () => setScale(1, true));
  viewer?.addEventListener("close", () => {
    document.body.classList.remove("viewer-open");
    trigger?.focus({ preventScroll: true });
  });
  viewer?.addEventListener("click", (e) => {
    const box = viewer.getBoundingClientRect();
    if (e.target === viewer && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) {
      viewer.close();
    }
  });

  const copyBtn = $("#copy-bibtex");
  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#bibtex").textContent);
      copyBtn.textContent = "Copied ✓";
    } catch {
      const r = document.createRange();
      r.selectNodeContents($("#bibtex"));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(r);
      copyBtn.textContent = "Selected";
    }
    setTimeout(() => (copyBtn.textContent = "Copy"), 1800);
  });

  // Preserve current section anchor when switching between Current and Revised Preview
  const compareSwitch = $("#compare-switch");
  if (compareSwitch) {
    compareSwitch.addEventListener("click", (e) => {
      const activeNav = $(".topnav a.active")?.getAttribute("href");
      if (activeNav && activeNav.startsWith("#")) {
        e.preventDefault();
        window.location.href = `${compareSwitch.getAttribute("href").split("#")[0]}${activeNav}`;
      }
    });
  }
})();
