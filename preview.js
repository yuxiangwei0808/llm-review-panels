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
  const fmtSigned = (v, d = 2) => {
    const clean = Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v;
    if (clean === 0) return (0).toFixed(d);
    return `${clean > 0 ? "+" : "−"}${Math.abs(clean).toFixed(d)}`;
  };

  /* =========================================================================
     1. High-Contrast Parallel 4-Stage Audit Cards (Desktop + Mobile Stack)
     ========================================================================= */
  const PV_STAGES = [
    {
      k: "independent",
      human: "Human reviews",
      title: "Independent review",
      sub: "8 LLMs · 8 model families",
      outcome: "2–4× error corr. · 33–47% missed",
      amber: false,
      caption:
        "<strong>Stage 1 — Independent review:</strong> Eight LLMs from eight families review each paper alone. Together they equal only 2.4–3.0 humans, miss 33–47% of human-raised weaknesses, and show 2–4× higher error correlation than human pairs.",
    },
    {
      k: "rebuttal",
      human: "Author response",
      title: "Rebuttal",
      sub: "Reads Stage 1 + author reply",
      outcome: "8–13% shift · No accuracy gain",
      amber: true,
      caption:
        "<strong>Stage 2 — Rebuttal (from Stage 1):</strong> Models read the OpenReview author response. Ratings shift on 8–13% of reviews (16% with replies to each LLM's own critique), yet accuracy against human outcomes does not improve.",
    },
    {
      k: "discussion",
      human: "Human deliberation",
      title: "Discussion",
      sub: "Reads Stage 1 + peer reviews",
      outcome: "+0.23 to +0.29 corr. · Spread halves",
      amber: false,
      caption:
        "<strong>Stage 3 — Discussion (from Stage 1):</strong> Models read peers' Stage 1 reviews and scores. Score spread halves and pairwise error correlation surges +0.23 to +0.29 across venues, worsening misjudgments on four of six venues.",
    },
    {
      k: "ac",
      human: "Official decision",
      title: "Area chair",
      sub: "9 LLM chairs read Stage 1 reviews",
      outcome: "11.2% all-9 wrong · 86% false accept",
      amber: false,
      caption:
        "<strong>Stage 4 — Area chair (from Stage 1):</strong> Nine LLM chairs read the reviews and decide accept/reject. All nine make the same wrong decision on 11.2% of papers with panel reviews (86% false accepts), vs. 5.8% with human reviews.",
    },
  ];

  let pvStage = "independent";

  function renderPvPipeline() {
    const host = $("#pv-pipeline");
    if (!host) return;
    host.innerHTML = `
      <div class="pv-human-rail" aria-label="Sequential human conference flow">
        ${PV_STAGES.map((s) => `<div class="pv-human-pill">${esc(s.human)}</div>`).join("")}
      </div>
      <div class="pv-branch-bar" aria-hidden="true">
        <span>STAGE 1 REVIEWS</span>
        <span class="pv-branch-line"></span>
        <span>BRANCHES IN PARALLEL TO STAGES 2, 3 &amp; 4</span>
        <span class="pv-branch-line"></span>
      </div>
      <div class="pv-stage-grid" role="tablist" aria-label="Four peer review stages">
        ${PV_STAGES.map(
          (s, i) => `
          <button type="button" class="pv-stage-btn" role="tab" data-pv-stage="${s.k}" aria-selected="${s.k === pvStage ? "true" : "false"}">
            <div class="pv-stage-top">
              <span class="pv-stage-num">${i + 1}</span>
              <span class="pv-stage-name">${esc(s.title)}</span>
            </div>
            <div class="pv-stage-sub">${esc(s.sub)}</div>
            <div class="pv-stage-outcome ${s.amber ? "is-amber" : ""}">${esc(s.outcome)}</div>
          </button>`,
        ).join("")}
      </div>
    `;
    $$("[data-pv-stage]", host).forEach((b) =>
      b.addEventListener("click", () => {
        pvStage = b.dataset.pvStage;
        renderPvPipeline();
      }),
    );
    const cur = PV_STAGES.find((s) => s.k === pvStage) || PV_STAGES[0];
    $("#pv-stage-caption").innerHTML = cur.caption;
  }
  renderPvPipeline();

  /* =========================================================================
     2. At-a-Glance 6-Row Remedies Comparison Matrix (+ Discussion Reference)
     ========================================================================= */
  const P = D.remedies_pooled;
  const G = D.remedies_by_group;
  const overPct = D.share_overrated * 100; // 64%
  const plainPct = P.second_look.share_fell * 100; // 17%

  const sig = (ci, val) => (ci ? ci[0] > 0 || ci[1] < 0 : Math.abs(val) >= 0.015);
  const clsSigned = (val, ci, higherBetter) => {
    if (!sig(ci, val)) return "flat";
    return (higherBetter ? val > 0 : val < 0) ? "good" : "bad";
  };

  const fam23 = G.families["2023-25"];
  const disc23 = G.discussion["2023-25"];

  const ROWS = [
    {
      id: "families",
      lever: "Who sits",
      leverCls: "",
      name: "More model families (8 vs. 4)",
      baseline: "2023–25 · vs. 4-family panel",
      aimStatus: "no",
      aim: "No",
      scoreStatus: "yes",
      score: "Yes (strength)",
      fellPct: null,
      fellNote: "N/A (different panels)",
      rankText: `${fmtSigned(fam23.score_corr.change)}${sig(fam23.score_corr.ci, fam23.score_corr.change) ? "*" : ""}`,
      rankCls: clsSigned(fam23.score_corr.change, fam23.score_corr.ci, true),
      errText: `${fmtSigned(fam23.error_corr.change)}${sig(fam23.error_corr.ci, fam23.error_corr.change) ? "*" : ""}`,
      errCls: clsSigned(fam23.error_corr.change, fam23.error_corr.ci, false),
      verdict:
        "Raises score correlation by +0.04, yet pairwise error correlation rises (+0.05 to +0.07). The four strongest models alone match all eight—gains come from model strength, not family independence.",
    },
    {
      id: "roles",
      lever: "Who sits",
      leverCls: "",
      name: "Specialized reviewer roles",
      baseline: "Pooled 2021–25 · vs. plain revision",
      aimStatus: "partly",
      aim: "Partly",
      scoreStatus: "no",
      score: "No",
      fellPct: P.roles.share_fell * 100,
      rankText: `${fmtSigned(P.roles.rank_change)}${sig(P.roles.rank_change_ci, P.roles.rank_change) ? "*" : ""}`,
      rankCls: clsSigned(P.roles.rank_change, P.roles.rank_change_ci, true),
      errText: `${fmtSigned(P.roles.errcorr_change)}${sig(P.roles.errcorr_change_ci, P.roles.errcorr_change) ? "*" : ""}`,
      errCls: clsSigned(P.roles.errcorr_change, P.roles.errcorr_change_ci, false),
      verdict:
        "Cuts missed weaknesses by 2–4 points on 2021–22 venues, yet triggers blanket deflation on 79% of papers (vs. 64% overrated) and lowers 2023–25 score correlation (−0.04).",
    },
    {
      id: "notes",
      lever: "What they read",
      leverCls: "t-amber",
      name: "Show 3 missed weaknesses",
      baseline: "Pooled 2021–25 · vs. plain revision",
      aimStatus: "yes",
      aim: "Yes",
      scoreStatus: "partly",
      score: "Slightly",
      fellPct: P.notes.share_fell * 100,
      rankText: `${fmtSigned(P.notes.rank_change)}${sig(P.notes.rank_change_ci, P.notes.rank_change) ? "*" : ""}`,
      rankCls: clsSigned(P.notes.rank_change, P.notes.rank_change_ci, true),
      errText: `${fmtSigned(P.notes.errcorr_change)}${sig(P.notes.errcorr_change_ci, P.notes.errcorr_change) ? "*" : ""}`,
      errCls: clsSigned(P.notes.errcorr_change, P.notes.errcorr_change_ci, false),
      verdict:
        "The only fix that avoids blanket deflation (47% fell): models write 56–66% of valid missed flaws into critiques (vs. 9–14% decoys), yet numerical score correlation stays completely flat (0.00 pooled).",
    },
    {
      id: "discussion",
      isRef: true,
      lever: "Baseline (Stage 3)",
      leverCls: "t-err",
      name: "Full peer discussion",
      baseline: "Pooled 2021–25 · Stage 3 reference",
      aimStatus: "no",
      aim: "Baseline",
      scoreStatus: "no",
      score: "No",
      fellPct: P.discussion.share_fell * 100,
      rankText: `${fmtSigned(P.discussion.rank_change)}*`,
      rankCls: "bad",
      errText: `${fmtSigned(P.discussion.errcorr_change)}*`,
      errCls: "bad",
      verdict:
        "Reference Stage 3 failure: halves score spread, drops 75% of papers together, lowers score correlation (−0.04 pooled), and spikes pairwise error correlation by +0.25 pooled.",
    },
    {
      id: "restricted",
      lever: "How they interact",
      leverCls: "t-err",
      name: "Restricted discussion (hidden verdicts)",
      baseline: "Pooled 2021–25 · vs. plain revision",
      aimStatus: "partly",
      aim: "Partly",
      scoreStatus: "no",
      score: "No",
      fellPct: P.discussion_masked.share_fell * 100,
      rankText: `${fmtSigned(P.discussion_masked.rank_change)}*`,
      rankCls: "bad",
      errText: `${fmtSigned(P.discussion_masked.errcorr_change)}*`,
      errCls: "bad",
      verdict:
        "Masking peer scores and verdicts removes only 1/3–1/2 of the correlation spike (+0.14 to +0.17 across all three restricted protocols) while pushing 86% of paper scores down together.",
    },
    {
      id: "no_discussion",
      lever: "How they interact",
      leverCls: "t-err",
      name: "Skip discussion",
      baseline: "2023–25 · vs. full peer discussion",
      aimStatus: "yes",
      aim: "Yes",
      scoreStatus: "yes",
      score: "Preserves Stage 1",
      fellPct: null,
      fellNote: "0% (keeps Stage 1)",
      rankText: `${fmtSigned(-disc23.score_corr.change)}*`,
      rankCls: "good",
      errText: `${fmtSigned(-disc23.error_corr.change)}*`,
      errCls: "good",
      verdict:
        "Simply averaging independent Stage 1 reviews is the only interaction protocol that avoids the +0.24 to +0.27 conformity spike and accuracy drop.",
    },
    {
      id: "human_chairs",
      lever: "Who decides",
      leverCls: "t-human",
      name: "Give chairs human reviews",
      baseline: "Pooled 2021–25 · 9 LLM area chairs",
      aimStatus: "partly",
      aim: "Partly",
      scoreStatus: "na",
      score: "N/A",
      fellPct: null,
      fellNote: "11.2% → 5.8% all-9 wrong",
      rankText: "—",
      rankCls: "flat",
      errText: "−5.4 pp",
      errCls: "good",
      verdict:
        "Halves unanimous 9-chair decision errors (11.2% → 5.8% pooled), yet all nine LLM chairs still make the exact same wrong accept/reject call on 2–13% of papers.",
    },
  ];

  let activeRow = "restricted";

  function renderMatrix() {
    const host = $("#pv-remedy-matrix");
    if (!host) return;
    const cur = ROWS.find((r) => r.id === activeRow) || ROWS[0];

    host.innerHTML = `
      <div class="pv-matrix-legend">
        <span><strong>Why scores fail to improve:</strong> panels overrate <strong>${overPct.toFixed(0)}%</strong> of papers, yet almost every intervention pushes <strong>75–86%</strong> down together.</span>
        <div class="pv-matrix-legend-marks">
          <span><i class="pv-mark-swatch plain"></i>Plain revision (${plainPct.toFixed(0)}%)</span>
          <span><i class="pv-mark-swatch over"></i>Overrated share (${overPct.toFixed(0)}%)</span>
        </div>
      </div>

      <div class="pv-matrix-head" aria-hidden="true">
        <span>Fix &amp; baseline</span>
        <span>Aim met?</span>
        <span>Scores better?</span>
        <span>% Papers fell</span>
        <span>Δ Score <span style="text-transform:none">r</span></span>
        <span>Δ Error <span style="text-transform:none">ρ<sub>e</sub></span></span>
      </div>

      <div class="pv-matrix-rows">
        ${ROWS.map((r) => {
          const isOver = r.fellPct !== null && r.fellPct > overPct;
          const fellHtml =
            r.fellPct !== null
              ? `
              <div class="pv-fell-track" title="${r.fellPct.toFixed(0)}% of papers dropped (plain ${plainPct.toFixed(0)}%, overrated ${overPct.toFixed(0)}%)">
                <div class="pv-fell-mark plain" style="left:${plainPct.toFixed(1)}%"></div>
                <div class="pv-fell-mark over" style="left:${overPct.toFixed(1)}%"></div>
                <div class="pv-fell-fill" style="width:${r.fellPct.toFixed(1)}%;background:${isOver ? "var(--err)" : "var(--amber)"}"></div>
              </div>
              <span class="pv-fell-num ${isOver ? "is-over" : ""}">${r.fellPct.toFixed(0)}%${isOver ? " (blanket)" : ""}</span>`
              : `<span class="pv-fell-num" style="color:var(--muted)">${esc(r.fellNote)}</span>`;

          return `
            <button type="button" class="pv-row ${r.isRef ? "is-ref" : ""}" data-pv-row="${r.id}" aria-pressed="${r.id === activeRow ? "true" : "false"}">
              <div class="pv-row-name">
                <span class="pv-lever-tag ${r.leverCls}">${esc(r.lever)}</span>
                <span class="pv-row-title">${esc(r.name)}</span>
                <span class="pv-row-meta">${esc(r.baseline)}</span>
              </div>
              <div>
                <span class="pv-mob-k">Aim met?</span>
                <span class="status-pill ${r.aimStatus}">${esc(r.aim)}</span>
              </div>
              <div>
                <span class="pv-mob-k">Scores better?</span>
                <span class="status-pill ${r.scoreStatus}">${esc(r.score)}</span>
              </div>
              <div class="pv-fell-cell">
                <span class="pv-mob-k">% Papers fell</span>
                ${fellHtml}
              </div>
              <div class="pv-num-cell ${r.rankCls}">
                <span class="pv-mob-k">Δ Score <span style="text-transform:none">r</span></span>
                ${esc(r.rankText)}
              </div>
              <div class="pv-num-cell ${r.errCls}">
                <span class="pv-mob-k">Δ Error <span style="text-transform:none">ρ<sub>e</sub></span></span>
                ${esc(r.errText)}
              </div>
            </button>`;
        }).join("")}
      </div>

      <div class="pv-row-drawer" aria-live="polite">
        <div class="pv-drawer-head">
          <strong>${esc(cur.name)}</strong>
          <span class="pv-drawer-scope">${esc(cur.baseline)}</span>
        </div>
        <p class="diag-text">${esc(cur.verdict)}</p>
      </div>
    `;

    $$("[data-pv-row]", host).forEach((b) =>
      b.addEventListener("click", () => {
        activeRow = b.dataset.pvRow;
        renderMatrix();
      }),
    );
  }
  renderMatrix();
})();
