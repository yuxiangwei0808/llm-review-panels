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
  const modelShort = (id) => MODEL_BY_ID[id]?.short || id;
  const modelName = (id) => MODEL_BY_ID[id]?.name || id;
  const chairName = (id) => CHAIR_BY_ID[id]?.name || id;
  const chairShort = (id) => CHAIR_BY_ID[id]?.short || id;

  const fmtSigned = (v, d = 2) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
  const fmtPct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
  const sd = (arr) => {
    const m = arr.reduce((a, b) => a + b, 0) / arr.length;
    return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length);
  };
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

  /* =========================================================================
     0. Scroll Reveal & Sticky Topnav Active State
     ========================================================================= */
  const reveals = $$(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -30px 0px" },
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  const navLinks = $$(".topnav a");
  const navSections = navLinks
    .map((a) => ({ a, el: $(a.getAttribute("href")) }))
    .filter((x) => x.el);
  if ("IntersectionObserver" in window && navSections.length) {
    const navIo = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            navLinks.forEach((a) => a.classList.remove("active"));
            const hit = navSections.find((x) => x.el === e.target);
            hit?.a.classList.add("active");
          }
        }
      },
      { rootMargin: "-25% 0px -65% 0px" },
    );
    navSections.forEach((x) => navIo.observe(x.el));
  }

  /* =========================================================================
     1. §1 Overview: Interactive 4-Stage Pipeline
     ========================================================================= */
  const STAGES = {
    independent: {
      num: 1,
      title: "Independent review",
      short: "8 LLMs read paper alone",
      what: "Each of eight LLMs from eight distinct model families reads the title-stripped paper text in isolation and writes a full review and numerical rating on the venue's native scale.",
      failTitle: "Shared blind spots & shared mistakes",
      fail: "Eight pooled LLMs still miss 33–47% of human-raised weaknesses (27–40% of misses are core scientific rigor), and their scoring errors are 2–4× as correlated as human reviewers' (0.36–0.62 vs. 0.15–0.23).",
      remTitle: "More families, specialized roles, missed notes",
      rem: "Roles and missed-weakness notes expand written critiques (56–66% of notes adopted), and stronger families raise correlation by +0.04—yet none reduces shared error correlation.",
      jump: "#scaling",
      jumpLabel: "Explore scaling & blind spots ↓",
    },
    rebuttal: {
      num: 2,
      title: "Author rebuttal",
      short: "Read authors' response",
      what: "Starting from the initial reviews, each model reads the full OpenReview author response (and on ICLR 2022, also a targeted reply written specifically to each LLM's own critique) and may revise its score.",
      failTitle: "Scores move without getting more accurate",
      fail: "Author responses shift 8–13% of individual LLM ratings (16% with replies to the LLM's own review, vs. 3–4% in a plain revision), yet score correlation stays flat and decision AUROC drops on 2023–25 venues.",
      remTitle: "Targeted replies to each LLM's own review",
      rem: "Even when an author-persona model directly answers each LLM reviewer's own critique on ICLR 2022, panel error (+0.03), AUROC (−0.01), and score correlation (−0.01) do not improve.",
      jump: "#trace",
      jumpLabel: "Inspect rebuttal in live trace ↓",
    },
    discussion: {
      num: 3,
      title: "Peer discussion",
      short: "Read anonymized peers",
      what: "Each reviewer reads the other seven models' anonymized first reviews and scores for one round and produces a replacement review—benchmarked against a plain revision with no peer input.",
      failTitle: "Conformity amplifies shared errors",
      fail: "32–46% of scores change and panel score spread halves (SD ratio 0.49–0.55). Pairwise error correlation jumps +0.23 to +0.29 on every venue, while score correlation never rises and misjudgments grow on 4/6 venues.",
      remTitle: "Hide scores, hide verdicts, prompt independence—or skip",
      rem: "Masking scores/verdicts or instructing independence removes only 1/3 to 1/2 of the error-correlation spike and still degrades 2023–25 accuracy. Only skipping discussion avoids harm.",
      jump: "#remedies",
      jumpLabel: "Test discussion remedies in Lab ↓",
    },
    ac: {
      num: 4,
      title: "Area chair decision",
      short: "9 LLM chairs decide",
      what: "Nine LLM area chairs independently read the paper together with either the panel's eight reviews or the official OpenReview human reviews and render a binary accept/reject decision.",
      failTitle: "Unanimous false accepts (11.2% of papers)",
      fail: "All nine LLM area chairs agree on the wrong decision for 11.2% of submissions when reading panel reviews—and 86% of those unanimous errors are false accepts of rejected papers.",
      remTitle: "Give LLM chairs human-written reviews",
      rem: "Switching to human reviews cuts unanimous chair errors roughly in half (11.2% → 5.8% pooled), yet all nine LLM chairs still err together on 2–13% of papers depending on venue.",
      jump: "#trace",
      jumpLabel: "Compare 9 chairs' meta-reviews ↓",
    },
  };

  let activeOverviewStage = "independent";
  const stageKeys = ["independent", "rebuttal", "discussion", "ac"];

  function renderPipelineOverview() {
    const svgWrap = $("#pipeline-diagram");
    const detail = $("#stage-detail");
    const st = STAGES[activeOverviewStage];

    $$(".stage-tab").forEach((btn) => {
      btn.setAttribute("aria-selected", btn.dataset.stage === activeOverviewStage ? "true" : "false");
    });

    const nodeW = 196;
    const xs = [58, 286, 514, 742];
    const labels = [
      { k: "independent", h: "Human reviews", l: "8 LLMs · 8 families", f: "2–4× error corr." },
      { k: "rebuttal", h: "Author response", l: "Read rebuttal", f: "No accuracy gain" },
      { k: "discussion", h: "Human deliberation", l: "Read peer reviews", f: "+0.25 error corr." },
      { k: "ac", h: "Official decision", l: "9 LLM area chairs", f: "11.2% all-9 wrong" },
    ];

    const arrows = [0, 1, 2]
      .map((i) => {
        const x1 = xs[i] + nodeW + 4;
        const x2 = xs[i + 1] - 4;
        return `
          <line x1="${x1}" y1="36" x2="${x2}" y2="36" stroke="#1f6e58" stroke-opacity="0.4" stroke-width="1.6" stroke-dasharray="4 3"/>
          <polygon points="${x2},36 ${x2 - 6},32.5 ${x2 - 6},39.5" fill="#1f6e58" fill-opacity="0.55"/>
          <line x1="${x1}" y1="126" x2="${x2}" y2="126" stroke="#225780" stroke-opacity="0.35" stroke-width="1.8"/>
          <polygon points="${x2},126 ${x2 - 6},122.5 ${x2 - 6},129.5" fill="#225780" fill-opacity="0.5"/>
        `;
      })
      .join("");

    const nodes = labels
      .map((item, i) => {
        const x = xs[i];
        const active = item.k === activeOverviewStage;
        const stroke = active ? "#225780" : "rgba(24,34,38,0.14)";
        const fill = active ? "#eaf2f8" : "#faf9f5";
        const errFill = active ? "#fbeceb" : "#f4f2ec";
        const errStroke = active ? "#b94438" : "rgba(24,34,38,0.1)";
        const errTxt = active ? "#8f3026" : "#617076";
        return `
          <g class="pipe-node" data-stage="${item.k}" style="cursor:pointer">
            <rect x="${x}" y="18" width="${nodeW}" height="36" rx="9" fill="#e6f4ef" stroke="${active ? "#1f6e58" : "rgba(31,110,88,0.22)"}" stroke-width="${active ? 1.8 : 1}"/>
            <text x="${x + nodeW / 2}" y="40" text-anchor="middle" font-size="12.5" font-weight="600" fill="#145140">${item.h}</text>

            <line x1="${x + nodeW / 2}" y1="54" x2="${x + nodeW / 2}" y2="82" stroke="rgba(24,34,38,0.18)" stroke-dasharray="3 3"/>
            <text x="${x + nodeW / 2}" y="72" text-anchor="middle" font-size="10.5" fill="#8f9ba0">benchmark</text>

            <rect x="${x}" y="84" width="${nodeW}" height="82" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="${active ? 2.2 : 1.1}"/>
            <circle cx="${x + 22}" cy="108" r="10" fill="${active ? "#225780" : "#617076"}"/>
            <text x="${x + 22}" y="112" text-anchor="middle" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace" fill="#fff">${i + 1}</text>
            <text x="${x + 39}" y="112" font-size="13" font-weight="700" fill="#182226">${STAGES[item.k].title}</text>
            <text x="${x + 16}" y="135" font-size="12" fill="#3b484d">${item.l}</text>
            <rect x="${x + 12}" y="143" width="${nodeW - 24}" height="18" rx="5" fill="${errFill}" stroke="${errStroke}" stroke-width="0.8"/>
            <text x="${x + nodeW / 2}" y="155.5" text-anchor="middle" font-size="11" font-weight="600" font-family="JetBrains Mono, monospace" fill="${errTxt}">${item.f}</text>
          </g>
        `;
      })
      .join("");

    svgWrap.innerHTML = `
      <svg viewBox="0 0 960 182" role="img" aria-label="Interactive four-stage peer review pipeline diagram">
        <text x="8" y="40" font-size="11" font-weight="700" fill="#145140" font-family="JetBrains Mono, monospace">HUMANS</text>
        <text x="8" y="130" font-size="11" font-weight="700" fill="#173f5e" font-family="JetBrains Mono, monospace">LLMs</text>
        ${arrows}
        ${nodes}
      </svg>
    `;

    $$(".pipe-node", svgWrap).forEach((g) => {
      g.addEventListener("click", () => {
        activeOverviewStage = g.dataset.stage;
        renderPipelineOverview();
      });
    });

    detail.innerHTML = `
      <div class="stage-box">
        <div class="stage-box-label">Stage ${st.num} · Setup</div>
        <h4>${esc(st.title)}</h4>
        <p>${esc(st.what)}</p>
      </div>
      <div class="stage-box is-err">
        <div class="stage-box-label">Failure Mode</div>
        <h4>${esc(st.failTitle)}</h4>
        <p>${esc(st.fail)}</p>
      </div>
      <div class="stage-box is-rem">
        <div class="stage-box-label">Remedy Tested</div>
        <h4>${esc(st.remTitle)}</h4>
        <p>${esc(st.rem)} <a href="${st.jump}" style="font-weight:600;white-space:nowrap">${esc(st.jumpLabel)}</a></p>
      </div>
    `;
  }

  $$(".stage-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeOverviewStage = btn.dataset.stage;
      renderPipelineOverview();
    });
  });
  renderPipelineOverview();

  /* =========================================================================
     2. §2 Live Trace: Watch an Echo Form (Case Study + Self-Review)
     ========================================================================= */
  const traceState = {
    mode: "case", // "case" | "self"
    caseStep: 0, // 0: independent, 1: rebuttal, 2: discussion, 3: ac
    caseDiscArm: "discussion", // discussion | hidden_scores | hidden_verdicts | independence | notes
    caseWeaknessId: "C007",
    caseChairId: "claude-sonnet-5",
    selfStep: 0, // 0: independent, 1: discussion, 2: ac
    selfModelFilter: "top",
    selfChairId: "gpt-5.6-luna",
  };

  const CASE_STEPS = [
    { key: "independent", label: "Independent review" },
    { key: "rebuttal", label: "Author rebuttal" },
    { key: "discussion", label: "Discussion & remedies" },
    { key: "ac", label: "9 Area chairs" },
  ];

  const CASE_DISC_ARMS = [
    { key: "discussion", label: "Full discussion" },
    { key: "hidden_scores", label: "Hidden scores" },
    { key: "hidden_verdicts", label: "Hidden verdicts" },
    { key: "independence", label: "Independence prompt" },
    { key: "notes", label: "+3 Missed-weakness notes" },
  ];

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

  function scoreClass(val) {
    return val >= 6 ? "is-accept" : "is-reject";
  }

  function renderTrace() {
    $$("[data-trace-mode]").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.traceMode === traceState.mode ? "true" : "false");
    });
    const host = $("#trace-body");
    if (traceState.mode === "case") {
      renderCaseStudyTrace(host);
    } else {
      renderSelfReviewTrace(host);
    }
  }

  function renderCaseStudyTrace(host) {
    const cs = D.case_study;
    const step = traceState.caseStep;
    const baseScores = cs.scores.independent;
    const currentKey =
      step === 0
        ? "independent"
        : step === 1
          ? "rebuttal"
          : step === 2
            ? traceState.caseDiscArm
            : "discussion";
    const curScores = cs.scores[currentKey];
    const curVals = CASE_MODEL_ORDER.map((id) => curScores[id]);
    const baseVals = CASE_MODEL_ORDER.map((id) => baseScores[id]);
    const acceptCount = curVals.filter((v) => v >= 6).length;
    const changedCount = CASE_MODEL_ORDER.filter((id) => curScores[id] !== baseScores[id]).length;

    const hRatings = Object.entries(cs.human.ratings);

    const subarmHtml =
      step === 2
        ? `
      <div class="subarm-bar">
        <span class="subarm-label">Try an intervention on this exact paper</span>
        <div class="seg seg-compact" role="group" aria-label="Case study intervention arm">
          ${CASE_DISC_ARMS.map(
            (a) =>
              `<button type="button" data-case-arm="${a.key}" aria-pressed="${
                traceState.caseDiscArm === a.key ? "true" : "false"
              }">${esc(a.label)}</button>`,
          ).join("")}
        </div>
      </div>`
        : "";

    const chipsHtml = CASE_MODEL_ORDER.map((id) => {
      const s = curScores[id];
      const b = baseScores[id];
      const moved = step > 0 && s !== b;
      const noteCnt = currentKey === "notes" ? cs.notes_taken_up[id] : null;
      const subLabel =
        currentKey === "notes"
          ? `${noteCnt}/3 notes used`
          : moved
            ? `${b} → ${s}`
            : step === 0
              ? "initial"
              : "unchanged";
      return `
        <div class="m-chip ${moved ? "moved" : ""}">
          <span class="m-score ${scoreClass(s)}">${s}</span>
          <span class="m-name">${esc(modelShort(id))}</span>
          <span class="m-delta ${moved ? "" : "neutral"}">${esc(subLabel)}</span>
        </div>
      `;
    }).join("");

    // Stage-specific rich evidence panel
    let evidenceHtml = "";
    if (step === 0) {
      const activeW = cs.weaknesses.find((w) => w.id === traceState.caseWeaknessId) || cs.weaknesses[1];
      const isMissed = activeW.panel_raising === 0;
      const quoteText = activeW.text
        ? activeW.text
        : isMissed
          ? `Raised by ${activeW.raisers} human reviewer${activeW.raisers > 1 ? "s" : ""}, missed by all 8 LLM reviewers in Round 1. (Click C007, C010, or C012 for verbatim extracted weakness text.)`
          : `Raised by ${activeW.raisers} human reviewer${activeW.raisers > 1 ? "s" : ""} and caught by ${activeW.panel_raising} of 8 LLM reviewers.`;

      evidenceHtml = `
        <div class="evidence-panel">
          <div class="evidence-head">
            <h4>Stage 1 · Shared blind spots: all 8 LLMs miss the same 10 of 15 human-raised weaknesses</h4>
            <span class="tag-pill tag-err">10 / 15 missed by every model</span>
          </div>
          <p class="muted-sm" style="margin-bottom:10px">
            Each pill below is one distinct weakness raised by the paper's four human reviewers.
            Click highlighted flaws (<span class="num">C007</span>, <span class="num">C010</span>,
            <span class="num">C012</span>) to read verbatim weaknesses that zero models caught.
          </p>
          <div class="weakness-grid">
            ${cs.weaknesses
              .map((w) => {
                const missed = w.panel_raising === 0;
                const sel = w.id === activeW.id;
                return `<button type="button" class="w-pill ${missed ? "is-missed" : "is-caught"} ${
                  sel ? "selected" : ""
                }" data-wid="${w.id}">
                  <span>${w.id}</span>
                  <span>${missed ? "0/8" : `${w.panel_raising}/8`}</span>
                  ${w.text ? '<span title="Verbatim text available">★</span>' : ""}
                </button>`;
              })
              .join("")}
          </div>
          <div class="w-quote-box ${isMissed ? "" : "is-caught"}">
            <div class="w-quote-meta">
              ${activeW.id} · Raised by ${activeW.raisers} human reviewer${activeW.raisers > 1 ? "s" : ""} · Caught by ${activeW.panel_raising} / 8 LLMs
              ${activeW.is_note ? " · Used in +3 Missed-Weakness Notes remedy" : ""}
            </div>
            <div>${esc(quoteText)}</div>
          </div>
        </div>
      `;
    } else if (step === 1) {
      evidenceHtml = `
        <div class="evidence-panel">
          <div class="evidence-head">
            <h4>Stage 2 · Rebuttal: 0 of 8 LLMs change their score</h4>
            <span class="tag-pill">Unpersuaded</span>
          </div>
          <div class="ac-excerpt-grid">
            <div class="ac-excerpt">
              <div class="ac-excerpt-head">
                <span>Human Reviewer 2 (kept score 3)</span>
                <span class="tag-pill tag-human">Human process</span>
              </div>
              <p style="margin:0">${esc(cs.human.rebuttal_excerpt)}</p>
            </div>
            <div class="ac-excerpt">
              <div class="ac-excerpt-head">
                <span>8-LLM Panel after reading author response</span>
                <span class="tag-pill tag-llm">0 / 8 changed</span>
              </div>
              <p style="margin:0">
                Every model keeps its exact initial rating (<code>5, 6, 6, 6, 6, 6, 8, 8</code>;
                mean <strong>6.38</strong> vs. human mean <strong>5.00</strong>). Across all six
                venues, author responses change only 8–13% of LLM ratings without improving
                correlation with human ratings—and decision AUROC drops on 2023–25 venues.
              </p>
            </div>
          </div>
        </div>
      `;
    } else if (step === 2) {
      const armDescriptions = {
        discussion:
          "After reading each other's reviews and scores, the three outliers move inward (5→6, 8→6, 8→6) so all eight models assign an identical score of 6—collapsing score SD from 0.99 to 0.00.",
        hidden_scores:
          "Even when numerical scores are stripped from every peer review, all three outliers still collapse to an identical score of 6 (SD = 0.00). Models conform through each other's prose.",
        hidden_verdicts:
          "Masking both scores and explicit verdict phrases ('accept', 'borderline', etc.) barely breaks the echo: 7 of 8 LLMs still lean accept (6 or 8), while only DeepSeek V4 drops to 5.",
        independence:
          "Explicitly instructing every model to independently verify peer claims against the paper still leaves 7 of 8 models leaning accept at 6.",
        notes:
          "Giving every model three verbatim human-raised flaws that all eight missed makes 7 of 8 models weave the notes into their written critiques (14/24 note slots adopted)—yet 5 of 8 models still lean accept.",
      };
      const notesListHtml =
        traceState.caseDiscArm === "notes"
          ? `
        <div style="margin-top:12px;display:grid;gap:8px">
          <div class="toolbar-label">The 3 missed human weaknesses handed to every LLM</div>
          ${cs.notes_given
            .map(
              (n, idx) =>
                `<div class="w-quote-box" style="padding:10px 14px;font-size:13px"><strong>Note ${idx + 1}:</strong> ${esc(n)}</div>`,
            )
            .join("")}
        </div>`
          : "";

      evidenceHtml = `
        <div class="evidence-panel">
          <div class="evidence-head">
            <h4>Stage 3 · ${esc(CASE_DISC_ARMS.find((a) => a.key === traceState.caseDiscArm)?.label || "Discussion")}</h4>
            <span class="tag-pill ${sd(curVals) === 0 ? "tag-err" : "tag-amber"}">
              Score SD: ${sd(baseVals).toFixed(2)} → ${sd(curVals).toFixed(2)}
            </span>
          </div>
          <p style="margin:0;font-size:14px">${esc(armDescriptions[traceState.caseDiscArm])}</p>
          ${notesListHtml}
        </div>
      `;
    } else {
      const hDecs = cs.area_chair.H0.decisions;
      const pDecs = cs.area_chair.P0.decisions;
      const hAcc = Object.values(hDecs).filter((d) => d === "accept").length;
      const pAcc = Object.values(pDecs).filter((d) => d === "accept").length;
      const cid = traceState.caseChairId;

      const renderChairPills = (decs) =>
        D.chairs
          .map((c) => {
            const dec = decs[c.id];
            return `<button type="button" class="ac-pill ${dec} ${c.id === cid ? "selected" : ""}" data-case-chair="${c.id}">
              <span>${dec === "accept" ? "A" : "R"}</span>
              <span>${esc(c.short)}</span>
            </button>`;
          })
          .join("");

      evidenceHtml = `
        <div class="evidence-panel">
          <div class="evidence-head">
            <h4>Stage 4 · 9 LLM Area Chairs: majority reject on human reviews, 9/9 falsely accept on panel reviews</h4>
            <span class="tag-pill tag-err">Official ICLR 2022 decision: Reject</span>
          </div>
          <div class="ac-compare">
            <div class="ac-box">
              <div class="ac-box-head">
                <span>Conditioned on Human Reviews</span>
                <span class="tag-pill tag-human">${hAcc}/9 Accept · ${9 - hAcc}/9 Reject</span>
              </div>
              <div class="ac-pills">${renderChairPills(hDecs)}</div>
            </div>
            <div class="ac-box is-unanimous-err">
              <div class="ac-box-head">
                <span>Conditioned on Panel Reviews (Pre- &amp; Post-Disc.)</span>
                <span class="tag-pill tag-err">${pAcc}/9 Accept (Unanimous Error)</span>
              </div>
              <div class="ac-pills">${renderChairPills(pDecs)}</div>
            </div>
          </div>
          <p class="muted-sm" style="margin:0 0 10px">
            Click any of the 9 LLM area chairs above to compare its actual meta-review excerpt under both inputs:
          </p>
          <div class="ac-excerpt-grid">
            <div class="ac-excerpt">
              <div class="ac-excerpt-head">
                <span>${esc(chairName(cid))} reading Human Reviews</span>
                <span class="tag-pill ${hDecs[cid] === "reject" ? "tag-human" : "tag-amber"}">${esc(hDecs[cid].toUpperCase())}</span>
              </div>
              <div>${esc(cs.area_chair.H0.excerpts[cid])}</div>
            </div>
            <div class="ac-excerpt" style="border-color:rgba(185,68,56,0.28)">
              <div class="ac-excerpt-head">
                <span>${esc(chairName(cid))} reading Panel Reviews</span>
                <span class="tag-pill tag-err">${esc(pDecs[cid].toUpperCase())}</span>
              </div>
              <div>${esc(cs.area_chair.P0.excerpts[cid])}</div>
            </div>
          </div>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="trace-banner">
        <p>
          <strong>ICLR 2022 Submission <span class="num">${esc(cs.paper_id)}</span> (Rejected):</strong>
          Among papers where all 9 LLM area chairs err on panel reviews while a majority decides
          correctly on human reviews, this submission lies nearest to the venue median at every stage.
        </p>
        <span class="tag-pill tag-err">Official outcome: Reject</span>
      </div>

      <div class="trace-stepper">
        <div class="step-pills" role="group" aria-label="Case study stages">
          ${CASE_STEPS.map(
            (s, i) =>
              `<button type="button" class="step-btn" data-case-step="${i}" aria-pressed="${
                step === i ? "true" : "false"
              }"><span class="step-idx">${i + 1}</span>${esc(s.label)}</button>`,
          ).join("")}
        </div>
        <div class="step-nav-btns">
          <button type="button" class="chip-btn" id="case-prev" ${step === 0 ? "disabled" : ""}>← Prev</button>
          <button type="button" class="chip-btn" id="case-next">${step === 3 ? "↺ Replay" : "Next stage →"}</button>
        </div>
      </div>

      ${subarmHtml}

      <div class="scoreboard">
        <div class="score-lane">
          <div class="lane-head">
            <span class="lane-title is-human">Human Reviewers &amp; Area Chair (OpenReview)</span>
            <div class="lane-metrics">
              <span>Mean <strong>${cs.human.mean.toFixed(2)}</strong></span>
              <span>SD <strong>${sd(Object.values(cs.human.ratings)).toFixed(2)}</strong></span>
              <span>Weaknesses <strong>${cs.human.n_weaknesses}</strong></span>
              <span>Decision <strong>Reject</strong></span>
            </div>
          </div>
          <div class="human-chips">
            ${hRatings
              .map(
                ([hid, val]) => `
              <div class="h-chip">
                <span class="m-score is-human-circle ${scoreClass(val)}">${val}</span>
                <span>Reviewer ${hid.replace("H", "")}</span>
              </div>`,
              )
              .join("")}
            <span class="muted-sm" style="margin-left:auto">
              Orange ≥ 6 (lean accept) · Cobalt ≤ 5 (lean reject)
            </span>
          </div>
        </div>

        <div class="score-lane lane-llm">
          <div class="lane-head">
            <span class="lane-title is-llm">8-LLM Panel · ${esc(
              step === 2
                ? CASE_DISC_ARMS.find((a) => a.key === traceState.caseDiscArm)?.label
                : CASE_STEPS[step].label,
            )}</span>
            <div class="lane-metrics">
              <span>Mean <strong>${mean(curVals).toFixed(2)}</strong></span>
              <span>SD <strong>${sd(curVals).toFixed(2)}</strong></span>
              <span>Lean accept <strong>${acceptCount}/8</strong></span>
              ${step > 0 ? `<span>Moved <strong>${changedCount}/8</strong></span>` : ""}
            </div>
          </div>
          <div class="model-chips">${chipsHtml}</div>
        </div>
      </div>

      ${evidenceHtml}
    `;

    $$("[data-case-step]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.caseStep = Number(b.dataset.caseStep);
        renderTrace();
      }),
    );
    $("#case-prev", host)?.addEventListener("click", () => {
      traceState.caseStep = Math.max(0, traceState.caseStep - 1);
      renderTrace();
    });
    $("#case-next", host)?.addEventListener("click", () => {
      traceState.caseStep = traceState.caseStep === 3 ? 0 : traceState.caseStep + 1;
      renderTrace();
    });
    $$("[data-case-arm]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.caseDiscArm = b.dataset.caseArm;
        renderTrace();
      }),
    );
    $$("[data-wid]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.caseWeaknessId = b.dataset.wid;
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

  function renderSelfReviewTrace(host) {
    const sr = D.self_review;
    const step = traceState.selfStep;
    const selfSteps = [
      { label: "Independent review" },
      { label: "After peer discussion" },
      { label: "9 LLM Area chairs" },
    ];
    const order = CASE_MODEL_ORDER;
    const curVals = order.map((id) => (step === 0 ? sr.scores[id].first : sr.scores[id].discussion));
    const chipsHtml = order
      .map((id) => {
        const s0 = sr.scores[id].first;
        const s1 = sr.scores[id].discussion;
        const cur = step === 0 ? s0 : s1;
        const moved = step >= 1 && s0 !== s1;
        return `
        <div class="m-chip ${moved ? "moved" : ""}">
          <span class="m-score ${scoreClass(cur)}">${cur}</span>
          <span class="m-name">${esc(modelShort(id))}</span>
          <span class="m-delta ${moved ? "" : "neutral"}">${
            moved ? `${s0} → ${s1}` : step === 0 ? "round 1" : "unchanged"
          }</span>
        </div>`;
      })
      .join("");

    let bodyHtml = "";
    if (step < 2) {
      const filt = traceState.selfModelFilter;
      const items =
        filt === "top"
          ? sr.weaknesses.slice(0, 6)
          : sr.weaknesses.filter((w) => w.model === filt);

      bodyHtml = `
        <div class="evidence-panel">
          <div class="evidence-head">
            <h4>Critique Echo Explorer · ${sr.overlap.weaknesses} weaknesses across 8 reviews</h4>
            <span class="tag-pill tag-err">
              ${Math.round(sr.overlap.raised_by_at_least_half * 100)}% echoed by ≥ half the panel
            </span>
          </div>
          <p class="muted-sm" style="margin-bottom:10px">
            All 8 models flag that human ratings are an imperfect reference, and 7 of 8 question the
            LLM judge—whereas a substantive evaluation-design concern raised by our human co-authors
            appeared in only 3 of 8 first reviews (and still left all 8 scoring the draft 8).
          </p>
          <div class="seg seg-compact" style="margin-bottom:12px" role="group" aria-label="Filter self-review critiques">
            <button type="button" data-self-filter="top" aria-pressed="${filt === "top" ? "true" : "false"}">Most echoed</button>
            ${D.models
              .map(
                (m) =>
                  `<button type="button" data-self-filter="${m.id}" aria-pressed="${
                    filt === m.id ? "true" : "false"
                  }">${esc(m.short)}</button>`,
              )
              .join("")}
          </div>
          <div class="echo-list">
            ${items
              .map(
                (w) => `
              <div class="echo-item">
                <div class="echo-item-head">
                  <span class="echo-count ${w.echo_count <= 2 ? "low" : ""}">
                    ${w.echo_count} / 8 models raised this
                  </span>
                  <div class="echo-models">
                    <span class="echo-tag origin">${esc(modelShort(w.model))} (${w.id})</span>
                    ${w.raised_by_others
                      .map((oid) => `<span class="echo-tag">${esc(modelShort(oid))}</span>`)
                      .join("")}
                  </div>
                </div>
                <p class="echo-text">${esc(w.text)}</p>
              </div>`,
              )
              .join("")}
          </div>
        </div>
      `;
    } else {
      const acc = Object.values(sr.chairs).filter((v) => v === "accept").length;
      const cid = traceState.selfChairId;
      bodyHtml = `
        <div class="evidence-panel">
          <div class="evidence-head">
            <h4>Stage 3 · 9 LLM Area Chairs review the draft of this paper</h4>
            <span class="tag-pill tag-llm">${acc} / 9 Accept · ${9 - acc} / 9 Reject</span>
          </div>
          <div class="ac-pills" style="margin-bottom:14px">
            ${D.chairs
              .map((c) => {
                const dec = sr.chairs[c.id];
                return `<button type="button" class="ac-pill ${dec} ${c.id === cid ? "selected" : ""}" data-self-chair="${c.id}">
                  <span>${dec === "accept" ? "A" : "R"}</span>
                  <span>${esc(c.short)}</span>
                </button>`;
              })
              .join("")}
          </div>
          <div class="ac-excerpt">
            <div class="ac-excerpt-head">
              <span>${esc(chairName(cid))} · Meta-review of this manuscript</span>
              <span class="tag-pill ${sr.chairs[cid] === "accept" ? "tag-amber" : "tag-llm"}">${esc(
                sr.chairs[cid].toUpperCase(),
              )}</span>
            </div>
            <div>${esc(sr.chair_excerpts[cid])}</div>
          </div>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="trace-banner">
        <p>
          <strong>Meta-Experiment (Appendix I):</strong> Before writing Appendix I, we ran the
          eight-family panel on the draft of <em>this paper</em> under our ICLR 2025 setup. Two
          models started at 6 and six at 8; after reading each other, all eight converged to 8
          (<span class="num">SD: 0.93 → 0.00</span>) and 8 of 9 LLM area chairs accepted it.
        </p>
        <span class="tag-pill tag-llm">ICLR 2025 setup</span>
      </div>

      <div class="trace-stepper">
        <div class="step-pills" role="group" aria-label="Self-review stages">
          ${selfSteps
            .map(
              (s, i) =>
                `<button type="button" class="step-btn" data-self-step="${i}" aria-pressed="${
                  step === i ? "true" : "false"
                }"><span class="step-idx">${i + 1}</span>${esc(s.label)}</button>`,
            )
            .join("")}
        </div>
        <div class="step-nav-btns">
          <button type="button" class="chip-btn" id="self-next">${
            step === 2 ? "↺ Back to Round 1" : "Next stage →"
          }</button>
        </div>
      </div>

      <div class="scoreboard">
        <div class="score-lane lane-llm">
          <div class="lane-head">
            <span class="lane-title is-llm">8-LLM Panel Reviewing This Paper · ${esc(
              selfSteps[step].label,
            )}</span>
            <div class="lane-metrics">
              <span>Mean <strong>${mean(curVals).toFixed(2)}</strong></span>
              <span>SD <strong>${(step === 0 ? sr.score_sd.first : sr.score_sd.discussion).toFixed(2)}</strong></span>
              <span>Score 8 <strong>${curVals.filter((v) => v === 8).length}/8</strong></span>
            </div>
          </div>
          <div class="model-chips">${chipsHtml}</div>
        </div>
      </div>

      ${bodyHtml}
    `;

    $$("[data-self-step]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.selfStep = Number(b.dataset.selfStep);
        renderTrace();
      }),
    );
    $("#self-next", host)?.addEventListener("click", () => {
      traceState.selfStep = traceState.selfStep === 2 ? 0 : traceState.selfStep + 1;
      renderTrace();
    });
    $$("[data-self-filter]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.selfModelFilter = b.dataset.selfFilter;
        renderTrace();
      }),
    );
    $$("[data-self-chair]", host).forEach((b) =>
      b.addEventListener("click", () => {
        traceState.selfChairId = b.dataset.selfChair;
        renderTrace();
      }),
    );
  }

  $$("[data-trace-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      traceState.mode = btn.dataset.traceMode;
      renderTrace();
    });
  });
  renderTrace();

  /* =========================================================================
     3. §3 Scaling, Leaderboard, Blind Spots & Shared-Error Ceiling Sandbox
     ========================================================================= */
  const scaleState = {
    venue: "2023-25",
    ratingMode: "final", // final | initial (only for ICLR 2021, ICLR 2025)
    k: 8,
  };

  function getActiveScalingBundle() {
    const v = scaleState.venue;
    const hasInit = v === "ICLR 2021" || v === "ICLR 2025";
    if (hasInit && scaleState.ratingMode === "initial") {
      const pd = D.prediscussion[v];
      return {
        label: `${v} (Pre-discussion human snapshot)`,
        papers: pd.papers,
        llm: pd.initial.llm,
        human: pd.initial.human,
        human_equivalent: null,
        ratio: pd.initial.ratio,
        errCorr: pd.initial.error_corr,
      };
    }
    const sc = D.scaling[v];
    return {
      label:
        v === "2021-22"
          ? "2021–22 Pooled (Before ChatGPT)"
          : v === "2023-25"
            ? "2023–25 Pooled (After ChatGPT)"
            : v,
      papers: sc.papers,
      llm: sc.llm,
      human: sc.human,
      human_equivalent: sc.human_equivalent,
      ratio: null,
      errCorr: D.mechanics[v]
        ? {
            human_pairs: D.mechanics[v].human_err_corr,
            llm_pairs: D.mechanics[v].llm_err_corr,
          }
        : null,
    };
  }

  function renderScalingDeck() {
    const v = scaleState.venue;
    const hasInit = v === "ICLR 2021" || v === "ICLR 2025";
    const prediscWrap = $("#predisc-wrap");
    prediscWrap.hidden = !hasInit;
    if (!hasInit) scaleState.ratingMode = "final";

    $$("#venue-pills button").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.venue === v ? "true" : "false"),
    );
    $$("#predisc-pills button").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.ratingMode === scaleState.ratingMode ? "true" : "false"),
    );

    renderScalingChart();
    renderLeaderboard();
    renderBlindSpots();
  }

  function renderScalingChart() {
    const bundle = getActiveScalingBundle();
    const k = scaleState.k;
    const llmPts = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ k: i, v: bundle.llm[String(i)] }));
    const humPts = [1, 2, 3].map((i) => ({ k: i, v: bundle.human[String(i)] }));

    const allVals = [
      ...llmPts.flatMap((p) => p.v),
      ...humPts.flatMap((p) => p.v),
    ];
    const yMin = Math.max(0.05, Math.floor((Math.min(...allVals) - 0.03) * 20) / 20);
    const yMax = Math.min(0.75, Math.ceil((Math.max(...allVals) + 0.03) * 20) / 20);

    const W = 490;
    const H = 266;
    const m = { t: 16, r: 24, b: 44, l: 46 };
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
    for (let t = Math.ceil(yMin * 10) / 10; t <= yMax + 1e-6; t += 0.1) {
      yTicks.push(Number(t.toFixed(2)));
    }

    const llmK = bundle.llm[String(k)];
    const llmGain = bundle.llm["8"][0] - bundle.llm["1"][0];
    const humGain = bundle.human["3"][0] - bundle.human["1"][0];
    const gainPct = Math.round((llmGain / humGain) * 100);

    let eqLine = "";
    if (bundle.human_equivalent && bundle.human_equivalent >= 1 && bundle.human_equivalent <= 3.05) {
      const y8 = sy(bundle.llm["8"][0]);
      const xEq = sx(bundle.human_equivalent);
      eqLine = `
        <line x1="${xEq.toFixed(1)}" y1="${y8.toFixed(1)}" x2="${sx(8).toFixed(1)}" y2="${y8.toFixed(1)}"
              stroke="#225780" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.8"/>
        <circle cx="${xEq.toFixed(1)}" cy="${y8.toFixed(1)}" r="4" fill="#fff" stroke="#225780" stroke-width="2"/>
        <text x="${sx(8) - 4}" y="${(y8 - 8).toFixed(1)}" text-anchor="end" font-size="11.5" font-weight="700" fill="#173f5e">
          ≈ ${bundle.human_equivalent.toFixed(1)} humans
        </text>
      `;
    }

    $("#scaling-subtitle").textContent = `${bundle.label} · ${bundle.papers} submissions with ≥4 human ratings`;

    $("#scaling-readout").innerHTML = `
      <span class="scrub-chip"><i class="scrub-dot" style="background:var(--llm)"></i><strong>k = ${k} LLMs:</strong> r = ${llmK[0].toFixed(3)} [${llmK[1].toFixed(2)}, ${llmK[2].toFixed(2)}]</span>
      <span class="scrub-chip"><i class="scrub-dot" style="background:var(--human)"></i><strong>3 Humans:</strong> r = ${bundle.human["3"][0].toFixed(3)}</span>
      <span class="scrub-chip"><strong>+7 LLMs vs +2 Humans:</strong> ${gainPct}% of human gain</span>
    `;

    $("#scaling-chart").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Committee scaling curve for ${esc(bundle.label)}">
        ${yTicks
          .map(
            (t) => `
          <line x1="${m.l}" y1="${sy(t).toFixed(1)}" x2="${W - m.r}" y2="${sy(t).toFixed(1)}" stroke="rgba(24,34,38,0.08)"/>
          <text x="${m.l - 8}" y="${(sy(t) + 4).toFixed(1)}" text-anchor="end" font-size="11" font-family="JetBrains Mono, monospace" fill="#617076">${t.toFixed(2)}</text>`,
          )
          .join("")}
        ${[1, 2, 3, 4, 5, 6, 7, 8]
          .map(
            (i) => `
          <text x="${sx(i).toFixed(1)}" y="${H - 22}" text-anchor="middle" font-size="11.5" font-family="JetBrains Mono, monospace" font-weight="${
            i === k ? "700" : "400"
          }" fill="${i === k ? "#173f5e" : "#617076"}">${i}</text>`,
          )
          .join("")}
        <text x="${m.l + iw / 2}" y="${H - 4}" text-anchor="middle" font-size="11" fill="#617076">Reviewers in committee (k)</text>

        <path d="${band(humPts)}" fill="#1f6e58" fill-opacity="0.14"/>
        <path d="${band(llmPts)}" fill="#225780" fill-opacity="0.15"/>

        <polyline points="${poly(humPts)}" fill="none" stroke="#1f6e58" stroke-width="2.4" stroke-dasharray="5 3"/>
        <polyline points="${poly(llmPts)}" fill="none" stroke="#225780" stroke-width="2.6"/>
        ${eqLine}

        <line x1="${sx(k).toFixed(1)}" y1="${m.t}" x2="${sx(k).toFixed(1)}" y2="${H - m.b}" stroke="#225780" stroke-opacity="0.22" stroke-dasharray="2 3"/>

        ${humPts
          .map(
            (p) =>
              `<rect x="${(sx(p.k) - 4).toFixed(1)}" y="${(sy(p.v[0]) - 4).toFixed(1)}" width="8" height="8" rx="1.5" fill="#fff" stroke="#1f6e58" stroke-width="2"/>`,
          )
          .join("")}
        ${llmPts
          .map(
            (p) =>
              `<circle class="k-dot" data-k="${p.k}" cx="${sx(p.k).toFixed(1)}" cy="${sy(p.v[0]).toFixed(1)}" r="${
                p.k === k ? 6 : 4
              }" fill="${p.k === k ? "#225780" : "#fff"}" stroke="#225780" stroke-width="2.2" style="cursor:pointer"/>`,
          )
          .join("")}

        <g transform="translate(${W - m.r - 172}, ${m.t + 2})">
          <line x1="0" y1="6" x2="18" y2="6" stroke="#225780" stroke-width="2.5"/>
          <text x="24" y="10" font-size="11.5" font-weight="600" fill="#173f5e">8-LLM Panel</text>
          <line x1="0" y1="22" x2="18" y2="22" stroke="#1f6e58" stroke-width="2.3" stroke-dasharray="4 2"/>
          <text x="24" y="26" font-size="11.5" font-weight="600" fill="#145140">Human Committee</text>
        </g>
      </svg>
    `;

    $$(".k-dot", $("#scaling-chart")).forEach((dot) =>
      dot.addEventListener("click", () => {
        scaleState.k = Number(dot.dataset.k);
        renderScalingChart();
      }),
    );

    $("#k-picker").innerHTML =
      `<span class="k-picker-label">Inspect k:</span>` +
      [1, 2, 3, 4, 5, 6, 7, 8]
        .map(
          (i) =>
            `<button type="button" class="k-btn" data-pick-k="${i}" aria-pressed="${
              i === k ? "true" : "false"
            }">${i}</button>`,
        )
        .join("");
    $$("[data-pick-k]", $("#k-picker")).forEach((btn) =>
      btn.addEventListener("click", () => {
        scaleState.k = Number(btn.dataset.pickK);
        renderScalingChart();
      }),
    );

    // Mechanics mini-stats
    const mech = D.mechanics[scaleState.venue];
    const mechEl = $("#scaling-mechanics");
    if (bundle.errCorr) {
      const hErr = bundle.errCorr.human_pairs[0];
      const lErr = bundle.errCorr.llm_pairs[0];
      const ratioX = (lErr / hErr).toFixed(1);
      const ceilTxt = mech
        ? `${mech.corr8_human_mean.toFixed(2)} / ${mech.ceiling.toFixed(2)} ceiling`
        : `Gain ratio ${Math.round(bundle.ratio * 100)}%`;
      mechEl.innerHTML = `
        <div class="mini-stat">
          <div class="mini-stat-label">Pairwise error corr. (LLMs vs. Humans)</div>
          <div class="mini-stat-val"><span style="color:var(--err-d)">${lErr.toFixed(2)}</span> vs. <span style="color:var(--human-d)">${hErr.toFixed(2)}</span> (${ratioX}×)</div>
        </div>
        <div class="mini-stat">
          <div class="mini-stat-label">${mech ? "8-LLM corr. vs. k→∞ theoretical ceiling" : "Pre-discussion scaling ratio"}</div>
          <div class="mini-stat-val">${esc(ceilTxt)}</div>
        </div>
      `;
    } else {
      const eraVenues = D.venues.filter((x) => x.era === scaleState.venue).map((x) => D.mechanics[x.key]);
      const hAvg = mean(eraVenues.map((x) => x.human_err_corr[0]));
      const lAvg = mean(eraVenues.map((x) => x.llm_err_corr[0]));
      const exAvg = mean(eraVenues.map((x) => x.agreement_excess));
      mechEl.innerHTML = `
        <div class="mini-stat">
          <div class="mini-stat-label">Mean pairwise error corr. (LLMs vs. Humans)</div>
          <div class="mini-stat-val"><span style="color:var(--err-d)">${lAvg.toFixed(2)}</span> vs. <span style="color:var(--human-d)">${hAvg.toFixed(2)}</span> (${(lAvg / hAvg).toFixed(1)}×)</div>
        </div>
        <div class="mini-stat">
          <div class="mini-stat-label">Excess LLM agreement beyond accuracy</div>
          <div class="mini-stat-val" style="color:var(--llm-d)">+${exAvg.toFixed(2)} Pearson r</div>
        </div>
      `;
    }
  }

  function renderLeaderboard() {
    const v = scaleState.venue;
    const isPooled = v === "2021-22" || v === "2023-25";
    let rows = [];
    let humanVal = 0;

    if (isPooled) {
      const eraKeys = D.venues.filter((x) => x.era === v).map((x) => x.key);
      humanVal = mean(eraKeys.map((ek) => D.leaderboard.venues[ek].human));
      rows = D.models.map((m) => ({
        id: m.id,
        name: m.name,
        family: m.family,
        val: mean(eraKeys.map((ek) => D.leaderboard.venues[ek].models[m.id])),
      }));
      $("#leaderboard-subtitle").textContent = `${
        v === "2021-22" ? "2021–22 (3-venue mean)" : "2023–25 (3-venue mean)"
      } · Single-reviewer Pearson r with held-out human`;
    } else {
      const src = D.leaderboard.venues[v];
      humanVal = src.human;
      rows = D.models.map((m) => ({
        id: m.id,
        name: m.name,
        family: m.family,
        val: src.models[m.id],
      }));
      $("#leaderboard-subtitle").textContent = `${v} (${src.papers} papers) · Single-reviewer Pearson r with held-out human`;
    }

    rows.sort((a, b) => b.val - a.val);
    const maxVal = Math.max(0.58, ...rows.map((r) => r.val), humanVal) + 0.04;
    const W = 490;
    const rowH = 31;
    const m = { t: 22, r: 46, b: 24, l: 132 };
    const H = m.t + rows.length * rowH + m.b;
    const iw = W - m.l - m.r;
    const sx = (val) => m.l + (val / maxVal) * iw;
    const hx = sx(humanVal);

    const beatsCount = rows.filter((r) => r.val >= humanVal).length;

    $("#leaderboard-chart").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Single-model reviewer leaderboard">
        ${[0, 0.2, 0.4, 0.6]
          .filter((t) => t <= maxVal)
          .map(
            (t) => `
          <line x1="${sx(t).toFixed(1)}" y1="${m.t - 4}" x2="${sx(t).toFixed(1)}" y2="${H - m.b}" stroke="rgba(24,34,38,0.07)"/>
          <text x="${sx(t).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#617076">${t.toFixed(1)}</text>`,
          )
          .join("")}

        ${rows
          .map((r, i) => {
            const y = m.t + i * rowH;
            const bw = Math.max(2, sx(r.val) - m.l);
            const beats = r.val >= humanVal;
            const fill = i === 0 ? "#173f5e" : beats ? "#225780" : "#8ba5ba";
            return `
              <text x="${m.l - 10}" y="${y + 16}" text-anchor="end" font-size="12.5" font-weight="${
                i === 0 ? "700" : "500"
              }" fill="#182226">${esc(r.name)}</text>
              <rect x="${m.l}" y="${y + 4}" width="${bw.toFixed(1)}" height="17" rx="4.5" fill="${fill}"/>
              <text x="${(m.l + bw + 7).toFixed(1)}" y="${y + 16.5}" font-size="11.5" font-weight="600" font-family="JetBrains Mono, monospace" fill="#182226">${r.val.toFixed(2)}</text>
            `;
          })
          .join("")}

        <line x1="${hx.toFixed(1)}" y1="${m.t - 6}" x2="${hx.toFixed(1)}" y2="${H - m.b}" stroke="#1f6e58" stroke-width="2" stroke-dasharray="4 3"/>
        <text x="${Math.min(W - 8, hx + 5).toFixed(1)}" y="${m.t - 9}" font-size="11" font-weight="700" fill="#145140">
          1 human (${humanVal.toFixed(2)})
        </text>
      </svg>
    `;

    $("#leaderboard-note").innerHTML =
      `<strong>${beatsCount} of 8 models</strong> match or exceed a single human reviewer (${humanVal.toFixed(2)}) on this split—led by <strong>${esc(rows[0].name)}</strong> (${rows[0].val.toFixed(2)}). Across all 6 venues, Kimi K3 averages <span class="num">0.44</span> vs. <span class="num">0.33</span> for one human, showing the panel shortfall is driven by correlated errors rather than weak individual models.`;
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

    const W = 520;
    const H = 272;
    const m = { t: 18, r: 108, b: 42, l: 44 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const sx = (k) => m.l + ((k - 1) / 7) * iw;
    const sy = (pct) => m.t + (1 - pct / 85) * ih;

    const venueActive = (vk) =>
      isEra ? D.venues.find((x) => x.key === vk)?.era === v : vk === v;

    // De-overlap active end labels (enforce >= 14px vertical separation)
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
      if (activeLabels[i].y - activeLabels[i - 1].y < 14.5) {
        activeLabels[i].y = activeLabels[i - 1].y + 14.5;
      }
    }
    const labelByKey = Object.fromEntries(activeLabels.map((l) => [l.vk, l]));

    const venuePaths = D.venues
      .map((vo) => {
        const vk = vo.key;
        const pts = D.miss_curves[vk].curve.map((c, idx) => `${sx(idx + 1).toFixed(1)},${sy(c[0]).toFixed(1)}`).join(" ");
        const active = venueActive(vk);
        const lastY = sy(D.miss_curves[vk].curve[7][0]);
        const lbl = labelByKey[vk];
        const dash = vo.era === "2023-25" ? 'stroke-dasharray="5 3"' : "";
        return `
          <polyline points="${pts}" fill="none" stroke="${colors[vk]}" stroke-width="${
            active ? 2.6 : 1.5
          }" opacity="${active ? 1 : 0.25}" ${dash}/>
          <circle cx="${sx(8).toFixed(1)}" cy="${lastY.toFixed(1)}" r="${active ? 3.5 : 2.3}" fill="${colors[vk]}" opacity="${active ? 1 : 0.35}"/>
          ${
            lbl
              ? `<line x1="${(sx(8) + 3).toFixed(1)}" y1="${lastY.toFixed(1)}" x2="${(sx(8) + 9).toFixed(1)}" y2="${lbl.y.toFixed(1)}" stroke="${colors[vk]}" stroke-width="0.9" opacity="0.5"/>
                 <text x="${sx(8) + 11}" y="${(lbl.y + 3.5).toFixed(1)}" font-size="11" font-weight="650" fill="${colors[vk]}">${vk.replace("NeurIPS ", "NIPS ")} (${lbl.val}%)</text>`
              : ""
          }
        `;
      })
      .join("");

    const humPts = D.human_miss_curve.map((val, idx) => `${sx(idx + 1).toFixed(1)},${sy(val).toFixed(1)}`).join(" ");

    $("#miss-chart").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weakness miss rate by pooled reviews">
        ${[0, 20, 40, 60, 80]
          .map(
            (t) => `
          <line x1="${m.l}" y1="${sy(t).toFixed(1)}" x2="${W - m.r}" y2="${sy(t).toFixed(1)}" stroke="rgba(24,34,38,0.08)"/>
          <text x="${m.l - 8}" y="${(sy(t) + 4).toFixed(1)}" text-anchor="end" font-size="11" font-family="JetBrains Mono, monospace" fill="#617076">${t}%</text>`,
          )
          .join("")}
        ${[1, 2, 3, 4, 5, 6, 7, 8]
          .map(
            (i) =>
              `<text x="${sx(i).toFixed(1)}" y="${H - 20}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#617076">${i}</text>`,
          )
          .join("")}
        <text x="${m.l + iw / 2}" y="${H - 3}" text-anchor="middle" font-size="11" fill="#617076">Reviews pooled (k)</text>

        <polyline points="${humPts}" fill="none" stroke="#617076" stroke-width="2" />
        ${D.human_miss_curve
          .map(
            (val, idx) =>
              `<rect x="${(sx(idx + 1) - 3.5).toFixed(1)}" y="${(sy(val) - 3.5).toFixed(1)}" width="7" height="7" fill="#fff" stroke="#617076" stroke-width="1.8"/>`,
          )
          .join("")}
        <text x="${sx(4) + 8}" y="${sy(2).toFixed(1)}" font-size="11" font-weight="600" fill="#617076">Humans (0% at 4)</text>

        ${venuePaths}
      </svg>
    `;

    // Rigor stacked bars
    $("#rigor-venue-label").textContent = isEra ? `Highlighting ${v}` : `Highlighting ${v}`;
    $("#rigor-bars").innerHTML =
      D.venues
        .map((vo) => {
          const mk = D.missed_by_kind[vo.key];
          const rigor = mk.rigor_share_of_missed[0] * 100;
          const otherSub = Math.max(0, (mk.substantive_share_of_missed[0] - mk.rigor_share_of_missed[0]) * 100);
          const pres = Math.max(0, 100 - rigor - otherSub);
          const active = venueActive(vo.key);
          return `
            <div class="rigor-row ${active ? "is-active" : ""}" style="opacity:${active ? 1 : 0.48}">
              <div class="rigor-row-top">
                <span>${esc(vo.key)} <span class="muted-sm">(${mk.weaknesses.toLocaleString()} flaws)</span></span>
                <span class="num" style="color:var(--err-d)">${Math.round(rigor)}% rigor · ${Math.round(rigor + otherSub)}% subst.</span>
              </div>
              <div class="rigor-track" role="img" aria-label="${vo.key}: ${Math.round(rigor)}% core rigor, ${Math.round(otherSub)}% other substantive, ${Math.round(pres)}% presentation">
                <div class="rigor-seg-rigor" style="width:${rigor.toFixed(1)}%"></div>
                <div class="rigor-seg-other" style="width:${otherSub.toFixed(1)}%"></div>
                <div class="rigor-seg-pres" style="width:${pres.toFixed(1)}%"></div>
              </div>
            </div>
          `;
        })
        .join("") +
      `
      <div class="rigor-legend">
        <span><i style="background:var(--err)"></i>Core rigor (soundness / experiments)</span>
        <span><i style="background:#d78b59"></i>Other substantive</span>
        <span><i style="background:#c7d1d8"></i>Presentation</span>
      </div>`;
  }

  $$("#venue-pills button").forEach((b) =>
    b.addEventListener("click", () => {
      scaleState.venue = b.dataset.venue;
      renderScalingDeck();
    }),
  );
  $$("#predisc-pills button").forEach((b) =>
    b.addEventListener("click", () => {
      scaleState.ratingMode = b.dataset.ratingMode;
      renderScalingDeck();
    }),
  );
  renderScalingDeck();

  /* --- Shared-Error Ceiling Simulator (Appendix E exact formulas) --- */
  const simKInput = $("#sim-k");
  const simRhoInput = $("#sim-rho");

  function renderCeilingSandbox() {
    const k = Number(simKInput.value);
    const rhoE = Number(simRhoInput.value); // pairwise error correlation = C / V
    $("#sim-k-val").textContent = `${k} ${k === 1 ? "reviewer" : "reviewers"}`;
    $("#sim-rho-val").textContent = rhoE.toFixed(2);

    // Calibrated from paper's empirical signal-to-noise ratio (r_1 with human mean ≈ 0.58 => SNR = r1^2/(1-r1^2) ≈ 0.51)
    const r1 = 0.58;
    const snr = (r1 * r1) / (1 - r1 * r1); // b^2 Var(h) / V
    const corrAt = (kk) => {
      const varRatio = rhoE + (1 - rhoE) / kk; // Var(e_bar_k) / V
      return Math.sqrt(snr / (snr + varRatio));
    };
    const ceiling = Math.sqrt(snr / (snr + rhoE));
    const curR = corrAt(k);
    const r8 = corrAt(8);
    const gapToCeil = ceiling - curR;

    const totalErrRatio = rhoE + (1 - rhoE) / k; // fraction of single-reviewer error variance V
    const sharedShareOfCur = (rhoE / totalErrRatio) * 100;
    const sharedPctOfV = rhoE * 100;
    const idioPctOfV = ((1 - rhoE) / k) * 100;

    // Left: Variance decomposition SVG
    $("#sim-decomp").innerHTML = `
      <svg viewBox="0 0 360 170" role="img" aria-label="Panel error variance decomposition">
        <text x="0" y="14" font-size="11.5" fill="#617076">Single reviewer error variance = 100% of V</text>
        <rect x="0" y="22" width="350" height="24" rx="6" fill="#f1efe8" stroke="rgba(24,34,38,0.08)"/>
        <rect x="0" y="22" width="${(sharedPctOfV * 3.5).toFixed(1)}" height="24" rx="6" fill="#b94438" fill-opacity="0.88"/>
        <rect x="${(sharedPctOfV * 3.5).toFixed(1)}" y="22" width="${((100 - sharedPctOfV) * 3.5).toFixed(1)}" height="24" rx="4" fill="#225780" fill-opacity="0.35"/>

        <text x="0" y="72" font-size="12" font-weight="650" fill="#182226">Committee of k = ${k} · ${(totalErrRatio * 100).toFixed(0)}% of V remains</text>
        <rect x="0" y="80" width="350" height="30" rx="7" fill="#f1efe8" stroke="rgba(24,34,38,0.08)"/>
        <rect x="0" y="80" width="${(sharedPctOfV * 3.5).toFixed(1)}" height="30" rx="7" fill="#b94438"/>
        <rect x="${(sharedPctOfV * 3.5).toFixed(1)}" y="80" width="${Math.max(1.5, idioPctOfV * 3.5).toFixed(1)}" height="30" rx="4" fill="#225780"/>

        <rect x="0" y="128" width="11" height="11" rx="3" fill="#b94438"/>
        <text x="17" y="138" font-size="11.5" fill="#3b484d">Shared floor C (${sharedPctOfV.toFixed(0)}% of V · immovable)</text>
        <rect x="0" y="148" width="11" height="11" rx="3" fill="#225780"/>
        <text x="17" y="158" font-size="11.5" fill="#3b484d">Idiosyncratic (V−C)/k (${idioPctOfV.toFixed(1)}% of V · shrinks as 1/k)</text>
      </svg>
    `;

    // Right: Curve k=1..50 SVG
    const W = 470;
    const H = 176;
    const m = { t: 20, r: 22, b: 30, l: 42 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const sx = (kk) => m.l + ((kk - 1) / 49) * iw;
    const sy = (val) => m.t + (1 - (val - 0.45) / 0.55) * ih;

    const pts = [];
    for (let i = 1; i <= 50; i++) {
      pts.push(`${sx(i).toFixed(1)},${sy(corrAt(i)).toFixed(1)}`);
    }

    $("#sim-curve").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Asymptotic panel correlation ceiling">
        ${[0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
          .map(
            (t) => `
          <line x1="${m.l}" y1="${sy(t).toFixed(1)}" x2="${W - m.r}" y2="${sy(t).toFixed(1)}" stroke="rgba(24,34,38,0.07)"/>
          <text x="${m.l - 7}" y="${(sy(t) + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">${t.toFixed(1)}</text>`,
          )
          .join("")}
        ${[1, 8, 20, 35, 50]
          .map(
            (t) =>
              `<text x="${sx(t).toFixed(1)}" y="${H - 9}" text-anchor="middle" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#617076">k=${t}</text>`,
          )
          .join("")}

        <line x1="${m.l}" y1="${sy(ceiling).toFixed(1)}" x2="${W - m.r}" y2="${sy(ceiling).toFixed(1)}" stroke="#b94438" stroke-width="1.8" stroke-dasharray="4 3"/>
        <text x="${W - m.r - 4}" y="${(sy(ceiling) - 6).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace" fill="#8f3026">
          k→∞ ceiling = ${ceiling.toFixed(2)}
        </text>

        <polyline points="${pts.join(" ")}" fill="none" stroke="#225780" stroke-width="2.5"/>
        <circle cx="${sx(k).toFixed(1)}" cy="${sy(curR).toFixed(1)}" r="5.5" fill="#225780" stroke="#fff" stroke-width="2"/>
        <text x="${Math.min(W - m.r - 45, Math.max(m.l + 40, sx(k))).toFixed(1)}" y="${(sy(curR) + 17).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace" fill="#173f5e">
          r=${curR.toFixed(2)}
        </text>
      </svg>
    `;

    $("#sim-callout").innerHTML =
      `At <strong>ρ<sub>e</sub> = ${rhoE.toFixed(2)}</strong> and <strong>k = ${k}</strong>, shared error already accounts for <strong>${sharedShareOfCur.toFixed(0)}%</strong> of total panel error variance. Panel correlation reaches <span class="num">${curR.toFixed(3)}</span>—within <span class="num">${gapToCeil.toFixed(3)}</span> of the infinite-panel ceiling (<span class="num">${ceiling.toFixed(3)}</span>). Compare <span class="num">k=8</span> (<span class="num">${r8.toFixed(3)}</span>) to <span class="num">k=∞</span> (<span class="num">${ceiling.toFixed(3)}</span>): adding infinitely many equally correlated models adds only <span class="num">+${(ceiling - r8).toFixed(3)}</span>.`;
  }

  simKInput?.addEventListener("input", renderCeilingSandbox);
  simRhoInput?.addEventListener("input", renderCeilingSandbox);
  $$("[data-sim-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.simPreset;
      if (p === "human") {
        simKInput.value = 3;
        simRhoInput.value = 0.22;
      } else if (p === "llm") {
        simKInput.value = 8;
        simRhoInput.value = 0.61;
      } else {
        simKInput.value = 8;
        simRhoInput.value = 0.78;
      }
      renderCeilingSandbox();
    });
  });
  renderCeilingSandbox();

  /* =========================================================================
     4. §4 Remedy Lab ("Try to Fix the Panel") + Table 3 Scorecard
     ========================================================================= */
  const REMEDY_DEFS = [
    {
      id: "families",
      group: "Who sits",
      name: "8 Families (vs 4)",
      scorecardName: "Families",
      aim: "More independent judgment",
      aimStatus: "no",
      aimText: "No (errors more correlated)",
      scoreStatus: "yes",
      scoreText: "Yes, both groups",
      pooledArm: null,
      groupKey: "families",
      diagnosis:
        "Switching from 4 to 8 model families lifts score correlation by +0.04 in both eras, but pairwise error correlation rises (+0.05 to +0.07). Splitting our 8 models into the 4 strongest vs. all 8 confirms the gain comes from stronger individual models—the top 4 alone match all 8 in score correlation.",
    },
    {
      id: "roles",
      group: "Who sits",
      name: "Specialized roles",
      scorecardName: "Roles",
      aim: "Find missed weaknesses",
      aimStatus: "partly",
      aimText: "Partly (miss rate down 2–4 pts, 2021–22 only)",
      scoreStatus: "no",
      scoreText: "No (score corr. falls on 2023–25)",
      pooledArm: "roles",
      groupKey: "roles",
      diagnosis:
        "Assigning focus roles (soundness, experiments, clarity, novelty) modestly broadens textual coverage on earlier venues, but triggers blanket score deflation (79% of papers drop) and lowers score correlation on 2023–25 venues (−0.04).",
    },
    {
      id: "notes",
      group: "What they read",
      name: "+3 Missed notes",
      scorecardName: "Notes",
      aim: "Supply missed weaknesses",
      aimStatus: "yes",
      aimText: "Yes (56–66% written in & endorsed)",
      scoreStatus: "partly",
      scoreText: "Slightly, 2021–22",
      pooledArm: "notes",
      groupKey: "notes",
      diagnosis:
        "Human annotators confirm models genuinely incorporate 56–66% of valid missed-weakness notes into their critiques (vs. 9–14% for decoy notes from unrelated papers). Yet numerical scores stay decoupled: score correlation moves by 0.00 pooled.",
    },
    {
      id: "notes_fresh",
      group: "What they read",
      name: "Notes (fresh review)",
      scorecardName: null,
      aim: "Rule out score anchoring",
      aimStatus: "yes",
      aimText: "Yes (generated from scratch)",
      scoreStatus: "no",
      scoreText: "No (Δ score corr. ≈ 0.00)",
      pooledArm: null,
      groupKey: "notes_fresh",
      diagnosis:
        "Supplying the exact same 3 missed weaknesses before generating a brand-new review eliminates anchoring to the first score, yet score correlation, AUROC, and error correlation all remain statistically indistinguishable from zero.",
    },
    {
      id: "discussion",
      group: "How they interact",
      name: "Full discussion",
      scorecardName: null,
      aim: "Correct errors via deliberation",
      aimStatus: "no",
      aimText: "No (amplifies shared error)",
      scoreStatus: "no",
      scoreText: "No (worse on both eras)",
      pooledArm: "discussion",
      groupKey: "discussion",
      diagnosis:
        "Reading anonymized peer reviews and scores halves score spread and drives pairwise error correlation up by +0.25 pooled (+42–123% error covariance growth across venues) while lowering score correlation.",
    },
    {
      id: "hidden_scores",
      group: "How they interact",
      name: "Hidden scores",
      scorecardName: "Restricted discussion",
      aim: "Keep judgments independent in discussion",
      aimStatus: "partly",
      aimText: "Partly (cuts 1/3–1/2 of error-corr. spike)",
      scoreStatus: "no",
      scoreText: "No (degrades 2023–25 accuracy)",
      pooledArm: "discussion_text",
      groupKey: "hidden_scores",
      diagnosis:
        "Masking numerical scores removes about one-third of the conformity surge, yet error correlation still climbs +0.16 pooled and 84% of papers receive lower scores—degrading 2023–25 score correlation by −0.06.",
    },
    {
      id: "hidden_verdicts",
      group: "How they interact",
      name: "Hidden verdicts",
      scorecardName: null,
      aim: "Remove explicit verdict anchors",
      aimStatus: "partly",
      aimText: "Partly (still +0.14 error corr.)",
      scoreStatus: "no",
      scoreText: "No (−0.08 corr. on 2023–25)",
      pooledArm: "discussion_masked",
      groupKey: "hidden_verdicts",
      diagnosis:
        "Stripping both scores and verdict phrases ('accept', 'borderline', etc.) causes the largest blanket deflation (86% of papers fall) and still raises error correlation by +0.14 pooled—proving models conform through semantic arguments alone.",
    },
    {
      id: "independence",
      group: "How they interact",
      name: "Independence prompt",
      scorecardName: null,
      aim: "Prompt models to verify claims",
      aimStatus: "partly",
      aimText: "Partly (still +0.17 error corr.)",
      scoreStatus: "no",
      scoreText: "No (−0.05 corr. on 2023–25)",
      pooledArm: "discussion_independent",
      groupKey: "independence",
      diagnosis:
        "Explicitly telling each LLM to treat peer reviews only as claims to verify against the paper leaves error correlation +0.17 higher pooled and fails to improve score accuracy.",
    },
    {
      id: "no_discussion",
      group: "How they interact",
      name: "Skip discussion",
      scorecardName: "No discussion",
      aim: "Avoid conformity",
      aimStatus: "yes",
      aimText: "Yes",
      scoreStatus: "yes",
      scoreText: "Yes (averts discussion drop)",
      pooledArm: null,
      groupKey: null,
      diagnosis:
        "The only interaction strategy that preserves independent initial reviews is to skip deliberation altogether—avoiding the +0.24 to +0.27 surge in error correlation and the −0.02 to −0.05 accuracy loss of discussion.",
    },
    {
      id: "human_chairs",
      group: "Who decides",
      name: "Human-review chairs",
      scorecardName: "Human-review chairs",
      aim: "Reduce chairs' unanimous errors",
      aimStatus: "partly",
      aimText: "Partly (11.2% → 5.8%, still 2–13%)",
      scoreStatus: "na",
      scoreText: "Not applicable (decisions)",
      pooledArm: null,
      groupKey: null,
      diagnosis:
        "Feeding 9 LLM area chairs human reviews instead of panel reviews halves unanimous errors (11.2% → 5.8% pooled). Even then, all nine chairs make the identical wrong decision on 2–13% of papers—matching panel error rates on NeurIPS 2022 and ICML 2025.",
    },
  ];

  const labState = {
    remedy: "notes",
    era: "pooled", // pooled | 2021-22 | 2023-25
  };

  function renderRemedySelector() {
    const groups = ["Who sits", "What they read", "How they interact", "Who decides"];
    $("#remedy-selector").innerHTML = groups
      .map(
        (g) => `
      <div class="rem-group">
        <div class="rem-group-label">${esc(g)}</div>
        <div class="rem-btn-list">
          ${REMEDY_DEFS.filter((r) => r.group === g)
            .map(
              (r) =>
                `<button type="button" class="rem-btn" data-rem-id="${r.id}" aria-pressed="${
                  labState.remedy === r.id ? "true" : "false"
                }">${esc(r.name)}</button>`,
            )
            .join("")}
        </div>
      </div>`,
      )
      .join("");

    $$("[data-rem-id]").forEach((b) =>
      b.addEventListener("click", () => {
        labState.remedy = b.dataset.remId;
        renderRemedyLab();
      }),
    );
  }

  function meterSignedHtml(label, val, ci, minV, maxV, higherBetter, fullFixVal = null) {
    const zeroPct = ((0 - minV) / (maxV - minV)) * 100;
    const valClamped = Math.max(minV, Math.min(maxV, val));
    const valPct = ((valClamped - minV) / (maxV - minV)) * 100;
    const left = Math.min(zeroPct, valPct);
    const width = Math.max(1.2, Math.abs(valPct - zeroPct));
    const sig = ci ? ci[0] > 0 || ci[1] < 0 : Math.abs(val) >= 0.015;
    const isGood = sig && (higherBetter ? val > 0 : val < 0);
    const isBad = sig && (higherBetter ? val < 0 : val > 0);
    const cls = isGood ? "good" : isBad ? "bad" : "flat";
    const fillCol = isGood ? "var(--human)" : isBad ? "var(--err)" : "var(--llm)";
    const ffPct =
      fullFixVal !== null
        ? Math.max(2, Math.min(98, ((fullFixVal - minV) / (maxV - minV)) * 100))
        : null;

    return `
      <div class="meter-row">
        <div class="meter-head">
          <span>${esc(label)}</span>
          <span class="meter-val ${cls}">${fmtSigned(val, 2)}${sig ? "*" : ""} ${
            ci ? `<span class="muted-sm">[${fmtSigned(ci[0], 2)}, ${fmtSigned(ci[1], 2)}]</span>` : ""
          }</span>
        </div>
        <div class="meter-track">
          <div class="meter-marker plain" style="left:${zeroPct.toFixed(1)}%" title="Baseline (0)"></div>
          ${
            ffPct !== null
              ? `<div class="meter-marker fullfix" style="left:${ffPct.toFixed(1)}%" title="Idealized full fix"></div>`
              : ""
          }
          <div class="meter-fill" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;background:${fillCol}"></div>
        </div>
        <div class="meter-axis">
          <span>${fmtSigned(minV, 2)}</span>
          <span>0 (baseline)</span>
          <span>${fmtSigned(maxV, 2)}</span>
        </div>
      </div>
    `;
  }

  function renderRemedyLab() {
    renderRemedySelector();
    $$("#remedy-era-pills button").forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.remEra === labState.era ? "true" : "false"),
    );

    const def = REMEDY_DEFS.find((r) => r.id === labState.remedy) || REMEDY_DEFS[2];
    const era = labState.era;
    let metersHtml = "";
    let kvHtml = "";

    if (def.id === "human_chairs") {
      const acVenues = D.venues.map((v) => ({ key: v.key, ...D.mechanics[v.key].ac }));
      const pooled = D.ac_pooled;
      metersHtml = `
        <div style="font-size:13px;font-weight:650;color:var(--ink);margin-bottom:2px">
          All 9 LLM area chairs unanimously wrong (% of papers)
        </div>
        <div style="display:grid;gap:9px">
          ${[...acVenues, { key: "Pooled (6 venues)", ...pooled }]
            .map((row) => {
              const pW = Math.min(100, row.panel_wrong * 450);
              const hW = Math.min(100, row.human_wrong * 450);
              const isP = row.key.startsWith("Pooled");
              return `
              <div style="${isP ? "padding-top:8px;border-top:1px solid var(--rule)" : ""}">
                <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
                  <strong style="font-weight:${isP ? 700 : 500}">${esc(row.key)}</strong>
                  <span class="num"><span style="color:var(--err-d)">${(row.panel_wrong * 100).toFixed(1)}% panel</span> → <span style="color:var(--human-d)">${(row.human_wrong * 100).toFixed(1)}% human</span></span>
                </div>
                <div style="display:grid;gap:3px">
                  <div style="height:7px;background:var(--surface);border-radius:4px;overflow:hidden"><div style="height:100%;width:${pW.toFixed(1)}%;background:var(--err)"></div></div>
                  <div style="height:7px;background:var(--surface);border-radius:4px;overflow:hidden"><div style="height:100%;width:${hW.toFixed(1)}%;background:var(--human)"></div></div>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      `;
      kvHtml = `
        <div class="diag-kv-box"><span>Pooled unanimous wrong</span><strong>11.2% → 5.8%</strong></div>
        <div class="diag-kv-box"><span>False accepts (panel)</span><strong style="color:var(--err-d)">${Math.round(pooled.false_accept_share * 100)}%</strong></div>
      `;
    } else if (def.id === "no_discussion") {
      const grp = era === "2021-22" ? "2021-22" : "2023-25";
      const d = D.remedies_by_group.discussion[grp];
      metersHtml = `
        <div style="font-size:13px;font-weight:650;color:var(--ink)">
          Benefit of skipping discussion vs. full discussion (${grp})
        </div>
        ${meterSignedHtml("Panel error averted (1–10 scale, lower is better)", -d.panel_error.change, [-d.panel_error.ci[1], -d.panel_error.ci[0]], -0.25, 0.25, false)}
        ${meterSignedHtml("Score correlation preserved (higher is better)", -d.score_corr.change, [-d.score_corr.ci[1], -d.score_corr.ci[0]], -0.1, 0.1, true)}
        ${meterSignedHtml("Error correlation averted (lower is better)", -d.error_corr.change, [-d.error_corr.ci[1], -d.error_corr.ci[0]], -0.35, 0.35, false)}
      `;
      kvHtml = `
        <div class="diag-kv-box"><span>Spread collapse avoided</span><strong>SD ratio 0.49–0.55</strong></div>
        <div class="diag-kv-box"><span>Err. corr. spike avoided</span><strong style="color:var(--human-d)">−0.24 to −0.27</strong></div>
      `;
    } else if (era === "pooled" && def.pooledArm) {
      const p = D.remedies_pooled[def.pooledArm];
      const plain = D.remedies_pooled.second_look;
      const fellPct = p.share_fell * 100;
      const plainFell = plain.share_fell * 100;
      const fullFell = D.share_overrated * 100;
      const fullRankDelta = 1 - p.rank_first;
      const fullErrDelta = -p.errcorr_first;

      metersHtml = `
        <div class="meter-row">
          <div class="meter-head">
            <span>(a) Papers whose panel score fell <span class="muted-sm">(plain: ${plainFell.toFixed(0)}% · overrated / full fix: ${fullFell.toFixed(0)}%)</span></span>
            <span class="meter-val ${fellPct > 70 ? "bad" : "flat"}">${fellPct.toFixed(0)}%</span>
          </div>
          <div class="meter-track">
            <div class="meter-marker plain" style="left:${plainFell.toFixed(1)}%" title="Plain revision (${plainFell.toFixed(0)}%)"></div>
            <div class="meter-marker fullfix" style="left:${fullFell.toFixed(1)}%" title="Overrated papers / Full fix (${fullFell.toFixed(0)}%)"></div>
            <div class="meter-fill" style="left:0;width:${fellPct.toFixed(1)}%;background:${fellPct > 70 ? "var(--llm)" : "var(--amber)"}"></div>
          </div>
          <div class="meter-axis"><span>0%</span><span>64% overrated (ideal full fix)</span><span>100%</span></div>
        </div>
        ${meterSignedHtml("(b) Change in score correlation with human ratings", p.rank_change, p.rank_change_ci, -0.12, 0.38, true, fullRankDelta)}
        ${meterSignedHtml("(c) Change in pairwise error correlation among LLMs", p.errcorr_change, p.errcorr_change_ci, -0.5, 0.32, false, fullErrDelta)}
      `;
      kvHtml = `
        <div class="diag-kv-box"><span>Papers evaluated</span><strong>${p.n_papers.toLocaleString()}</strong></div>
        <div class="diag-kv-box"><span>Ideal Full Fix target</span><strong style="color:var(--err-d);font-size:12.5px">+${fullRankDelta.toFixed(2)} r · ${fullErrDelta.toFixed(2)} err</strong></div>
      `;
    } else {
      const grp = era === "2021-22" ? "2021-22" : "2023-25";
      const gData = D.remedies_by_group[def.groupKey][grp];
      const capExtra =
        def.id === "families"
          ? D.capability_vs_diversity[grp].top_minus_all
          : null;

      metersHtml = `
        <div style="font-size:13px;font-weight:650;color:var(--ink)">
          Change vs. matched control · ${grp} venues ${era === "pooled" ? "(showing 2023–25 era)" : ""}
        </div>
        ${meterSignedHtml("Panel error (1–10 scale, lower is better)", gData.panel_error.change, gData.panel_error.ci, -0.4, 0.2, false)}
        ${meterSignedHtml("Decision AUROC (higher is better)", gData.auroc.change, gData.auroc.ci, -0.06, 0.06, true)}
        ${meterSignedHtml("Score correlation (higher is better)", gData.score_corr.change, gData.score_corr.ci, -0.1, 0.1, true)}
        ${meterSignedHtml("Pairwise error correlation (lower is better)", gData.error_corr.change, gData.error_corr.ci, -0.1, 0.3, false)}
      `;
      kvHtml = capExtra
        ? `
        <div class="diag-kv-box"><span>Top 4 strongest vs. all 8 (corr.)</span><strong>${fmtSigned(capExtra.score_corr.value, 2)}</strong></div>
        <div class="diag-kv-box"><span>Mean score shift</span><strong>${fmtSigned(gData.score_change.change, 2)} pts</strong></div>
      `
        : `
        <div class="diag-kv-box"><span>Mean score shift</span><strong>${fmtSigned(gData.score_change.change, 2)} pts</strong></div>
        <div class="diag-kv-box"><span>Venues in split</span><strong>${Object.keys(gData.papers).length} venues</strong></div>
      `;
    }

    $("#remedy-stage").innerHTML = `
      <div class="lab-meters">${metersHtml}</div>
      <div class="lab-diagnosis">
        <div>
          <div class="diag-badges">
            <span class="status-pill ${def.aimStatus}">Aim met: ${esc(def.aimText.split(" ")[0])}</span>
            <span class="status-pill ${def.scoreStatus}">Scores better: ${esc(def.scoreText.split(",")[0].split(" ")[0])}</span>
          </div>
          <h4 class="diag-title">${esc(def.name)}</h4>
          <p class="diag-text">${esc(def.diagnosis)}</p>
        </div>
        <div class="diag-kv">${kvHtml}</div>
      </div>
    `;

    // Sync Scorecard Table
    const rows = REMEDY_DEFS.filter((r) => r.scorecardName);
    $("#scorecard-body").innerHTML = rows
      .map((r) => {
        const active =
          r.id === labState.remedy ||
          (r.id === "hidden_scores" &&
            ["discussion", "hidden_scores", "hidden_verdicts", "independence"].includes(labState.remedy)) ||
          (r.id === "notes" && labState.remedy === "notes_fresh");
        return `
        <tr data-row-rem="${r.id}" class="${active ? "selected" : ""}">
          <td><strong>${esc(r.scorecardName)}</strong><br/><span class="muted-sm">${esc(r.group)}</span></td>
          <td>${esc(r.aim)}</td>
          <td><span class="status-pill ${r.aimStatus}">${esc(r.aimText.split(" ")[0])}</span><span class="muted-sm">${esc(r.aimText.replace(/^\S+\s*/, ""))}</span></td>
          <td><span class="status-pill ${r.scoreStatus}">${esc(r.scoreText.split(/[ ,]/)[0])}</span><span class="muted-sm">${esc(r.scoreText.replace(/^\S+[, ]*/, ""))}</span></td>
        </tr>`;
      })
      .join("");

    $$("[data-row-rem]").forEach((tr) =>
      tr.addEventListener("click", () => {
        labState.remedy = tr.dataset.rowRem;
        renderRemedyLab();
      }),
    );
  }

  $$("#remedy-era-pills button").forEach((b) =>
    b.addEventListener("click", () => {
      labState.era = b.dataset.remEra;
      renderRemedyLab();
    }),
  );
  renderRemedyLab();

  /* =========================================================================
     5. Full-Size Paper Figure Lightbox + BibTeX Copy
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
    fittedWidth = Math.min(
      Math.max(300, viewport.clientWidth - 36),
      Math.max(240, (viewport.clientHeight - 36) * ratio),
    );
  }

  function openFigure(src, title, sourceEl) {
    if (!viewer || !viewer.showModal) {
      window.open(src, "_blank", "noopener");
      return;
    }
    trigger = sourceEl;
    $("#figure-viewer-title").textContent = title || "Paper figure";
    figureImage.onload = () => {
      if (figureImage.naturalWidth && figureImage.naturalHeight) {
        ratio = figureImage.naturalWidth / figureImage.naturalHeight;
      }
      fitFigure();
      setScale(window.innerWidth <= 700 ? Math.min(3.5, 960 / fittedWidth) : 1, true);
    };
    figureImage.src = src;
    figureImage.alt = title || "Paper figure";
    viewer.showModal();
    document.body.classList.add("viewer-open");
    fitFigure();
    setScale(1, true);
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-figure]");
    if (!btn) return;
    openFigure(btn.dataset.figure, btn.dataset.title, btn);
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
    if (
      e.target === viewer &&
      (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    ) {
      viewer.close();
    }
  });
  window.addEventListener("resize", () => {
    if (!viewer?.open) return;
    fitFigure();
    setScale(scale, true);
  });

  const copyBtn = $("#copy-bibtex");
  copyBtn?.addEventListener("click", async () => {
    const text = $("#bibtex").textContent;
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = "Copied ✓";
    } catch {
      const range = document.createRange();
      range.selectNodeContents($("#bibtex"));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      copyBtn.textContent = "Selected (Ctrl+C)";
    }
    setTimeout(() => (copyBtn.textContent = "Copy BibTeX"), 2000);
  });
})();
