// 팩터 수익률 화면 — 기존 Shiny 대시보드(dashboard_server.py)의 동작을 브라우저에서 재현한다.
import { FREQUENCY_META, getSeries, loadQuintiles, loadReturns } from "./data.js";
import { annualReturns, arithmeticStats, cumulativeLog, dailyWindowStats, windowStats } from "./stats.js";

// desc 는 methodology.html '팩터별 계산' 의 정의 첫 문장 그대로다. 그쪽을 고치면 여기도 같이 고친다.
const FACTORS = [
  { code: "RM", name: "시장 수익률(코스피)", desc: "전체 투자 가능 시장 포트폴리오 수익률로써, 코스피 수익률을 사용한다." },
  { code: "RMRF", name: "시장 초과수익률", desc: "시장 포트폴리오 수익률에서 무위험수익률을 차감한 시장 초과수익률이다." },
  { code: "SMB", name: "사이즈", desc: "소형주 포트폴리오 평균 수익률에서 대형주 포트폴리오 평균 수익률을 차감한다." },
  { code: "HML", name: "가치", desc: "장부가치/시가총액이 높은 가치주 포트폴리오 평균에서 낮은 성장주 포트폴리오 평균을 차감한다." },
  { code: "MOM", name: "모멘텀", desc: "과거 수익률이 높은 Winner 포트폴리오 평균에서 낮은 Loser 포트폴리오 평균을 차감한다." },
  { code: "RMW", name: "수익성", desc: "영업수익성이 높은 Robust 포트폴리오 평균에서 낮은 Weak 포트폴리오 평균을 차감한다." },
  { code: "CMA", name: "투자", desc: "총자산 증가율이 낮은 Conservative 포트폴리오 평균에서 높은 Aggressive 포트폴리오 평균을 차감한다." },
];
const MARKET_WEIGHT_ONLY = new Set(["RM", "RMRF"]);
const BUCKETS = ["Q1", "Q2", "Q3", "Q4", "Q5"];
const WEIGHT_LABEL = { vw: "시가총액가중", ew: "동일가중" };
const MINUS = "−";

const state = {
  factor: "RM",
  frequency: "monthly",
  weight: "vw", // 사용자가 고른 값. 시장 팩터는 effectiveWeight() 가 vw 로 고정한다.
  start: null,
  end: null,
  tab: "cum",
  qview: "annual",
  preset: null,
};
let renderToken = 0;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function effectiveWeight() {
  return MARKET_WEIGHT_ONLY.has(state.factor) ? "vw" : state.weight;
}

// ---------- 형식 ----------

function withMinus(text) {
  if (Number(text) === 0) return text.replace("-", "");
  return text.startsWith("-") ? MINUS + text.slice(1) : text;
}
function fmtNum(value, digits = 2) {
  return value == null || !Number.isFinite(value) ? "–" : withMinus(value.toFixed(digits));
}
function fmtPct(value, digits = 2) {
  return value == null || !Number.isFinite(value) ? "–" : `${withMinus((value * 100).toFixed(digits))}%`;
}

// ---------- 날짜 ----------

// pandas Timestamp - DateOffset(years=n) 와 같다(2월 29일은 28일로).
function minusYears(iso, years) {
  const [y, m, d] = iso.split("-").map(Number);
  const ty = y - years;
  const last = new Date(Date.UTC(ty, m, 0)).getUTCDate();
  return `${String(ty).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

function selectedRange() {
  let { start, end } = state;
  if (start && end && start > end) [start, end] = [end, start];
  return { start, end };
}

function filterByDate(dates, values) {
  const { start, end } = selectedRange();
  const outDates = [];
  const outValues = [];
  dates.forEach((d, i) => {
    if ((start && d < start) || (end && d > end)) return;
    outDates.push(d);
    outValues.push(values[i]);
  });
  return { dates: outDates, values: outValues };
}

// ---------- 차트 공통 ----------

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function chartColors() {
  return {
    surface: cssVar("--chart-surface"),
    ink: cssVar("--chart-ink"),
    ink2: cssVar("--chart-ink-2"),
    grid: cssVar("--chart-grid"),
    axis: cssVar("--chart-axis"),
    series: cssVar("--series-1"),
    pos: cssVar("--bar-pos"),
    neg: cssVar("--bar-neg"),
    q: BUCKETS.map((_, i) => cssVar(`--q${i + 1}`)),
  };
}

function isNarrow() {
  return window.matchMedia("(max-width: 720px)").matches;
}

function baseLayout(c) {
  const font = cssVar("--font-sans");
  const axis = {
    gridcolor: c.grid,
    linecolor: c.axis,
    tickcolor: c.axis,
    zerolinecolor: c.axis,
    tickfont: { color: c.ink2, size: 13 },
    title: { font: { color: c.ink2, size: 13 } },
    automargin: true,
  };
  return {
    paper_bgcolor: c.surface,
    plot_bgcolor: c.surface,
    font: { family: font, color: c.ink2, size: 13 },
    margin: isNarrow() ? { l: 8, r: 8, t: 8, b: 8 } : { l: 12, r: 16, t: 10, b: 10 },
    hoverlabel: {
      bgcolor: c.surface,
      bordercolor: c.axis,
      font: { family: font, color: c.ink, size: 13 },
      align: "left",
    },
    xaxis: { ...axis },
    yaxis: { ...axis },
    showlegend: false,
    dragmode: "zoom",
  };
}

const PLOT_CONFIG = {
  displaylogo: false,
  responsive: true,
  modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
  locale: "ko",
};
// 좁은 화면에서는 도구 모음이 차트를 가리므로 숨긴다. 폭이 경계를 넘으면 다시 그리면서 반영된다.
function plotConfig() {
  return { ...PLOT_CONFIG, displayModeBar: isNarrow() ? false : "hover" };
}

function setChartState(chartId, stateName, message) {
  const box = document.getElementById(chartId).closest(".chart-box");
  box.dataset.state = stateName;
  if (message) $(".status-text", box).textContent = message;
}

// ---------- 차트 등장 효과: 왼쪽에서 최신까지 빠르게 그려진다 ----------

const REVEAL_MS = 650;
const canReveal = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// 다시 그리기 전에 선을 가려 두었다가(깜빡임 방지), 그린 뒤 왼쪽부터 드러낸다.
function prepReveal(chartId) {
  if (canReveal()) document.getElementById(chartId).setAttribute("data-reveal-prep", "");
}

function cancelReveal(chartId) {
  document.getElementById(chartId).removeAttribute("data-reveal-prep");
}

function playReveal(chartId) {
  const el = document.getElementById(chartId);
  const layers = el.querySelectorAll(".cartesianlayer .scatterlayer, .cartesianlayer .barlayer");
  // 애니메이션을 먼저 걸고 가림막을 걷어야 첫 프레임부터 끊김이 없다.
  if (canReveal()) {
    layers.forEach((layer) => {
      if (!layer.animate) return;
      layer.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
        duration: REVEAL_MS,
        easing: "cubic-bezier(0.25, 0.6, 0.3, 1)",
      });
    });
  }
  el.removeAttribute("data-reveal-prep");
}

// ---------- 차트 ----------

// 선택 기간 시작을 1로 둔 지수의 고점 대비 낙폭(0 이하). 성과 요약의 MDD 와 같은 정의다.
function drawdownSeries(rets) {
  let wealth = 1;
  let peak = 1;
  return rets.map((r) => {
    wealth *= r > -1 ? 1 + r : 0;
    if (wealth > peak) peak = wealth;
    return wealth / peak - 1;
  });
}

function renderCumulative(series) {
  const { dates, values } = filterByDate(series.dates, series.rets);
  if (!dates.length) {
    Plotly.purge("chart-cum");
    setChartState("chart-cum", "empty", "선택한 기간에 수익률 데이터가 없습니다.");
    return;
  }
  const c = chartColors();
  const cum = cumulativeLog(values);
  const custom = values.map((r, i) => [
    fmtPct(r),
    r > -1 ? fmtNum(Math.log1p(r), 4) : "–",
    fmtNum(cum[i], 4),
  ]);
  const layout = baseLayout(c);
  const { start, end } = selectedRange();
  layout.xaxis = {
    ...layout.xaxis,
    type: "date",
    range: start && end ? [start, end] : undefined,
    hoverformat: state.frequency === "monthly" ? "%Y-%m" : "%Y-%m-%d",
    // 눈금은 yyyy-mm. 한 달보다 좁게 확대해 눈금 간격이 하루·주 단위가 되면 같은 월 라벨이 겹치므로 일자까지 쓴다.
    // 눈금 간격이 1년 이상이면(긴 구간) 연도만 쓴다.
    tickformatstops: [
      { dtickrange: [null, "M1"], value: "%Y-%m-%d" },
      { dtickrange: ["M1", "M6"], value: "%Y-%m" },
      { dtickrange: ["M12", null], value: "%Y" },
    ],
    showspikes: true,
    spikemode: "across",
    spikesnap: "cursor",
    spikecolor: c.axis,
    spikethickness: 1,
    spikedash: "solid",
  };
  // 위: 누적 로그수익률, 아래: 같은 시간축의 낙폭(MDD 곡선)
  layout.xaxis.anchor = "y2";
  layout.yaxis = {
    ...layout.yaxis,
    domain: [0.3, 1],
    title: { ...layout.yaxis.title, text: "누적 로그수익률" },
    tickformat: ".2f",
  };
  layout.yaxis2 = {
    ...layout.yaxis,
    domain: [0, 0.26],
    anchor: "x",
    title: { ...layout.yaxis.title, text: "낙폭" },
    tickformat: ".0%",
    nticks: 3,
    rangemode: "tozero",
  };
  const dd = drawdownSeries(values);
  // 최대낙폭 지점에 표시하고, 곡선이 바닥에 붙지 않도록 아래 여유를 둔다.
  let low = 0;
  dd.forEach((v, i) => {
    if (v < dd[low]) low = i;
  });
  layout.yaxis2.range = [Math.min(dd[low] * 1.3, -0.05), 0];
  const nearEnd = low > dd.length / 2;
  layout.annotations = [
    {
      x: dates[low],
      y: dd[low],
      xref: "x",
      yref: "y2",
      text: `최대낙폭 ${fmtPct(dd[low], 1)}`,
      showarrow: false,
      xanchor: nearEnd ? "right" : "left",
      xshift: nearEnd ? -8 : 8,
      yanchor: "middle",
      font: { size: 12, color: c.ink2 },
    },
  ];
  layout.hovermode = "x";
  const drawn = Plotly.react(
    "chart-cum",
    [
      {
        type: "scatter",
        mode: "lines",
        x: dates,
        y: cum,
        line: { color: c.series, width: 1.75 },
        customdata: custom,
        hovertemplate:
          `<b>%{x|${state.frequency === "monthly" ? "%Y-%m" : "%Y-%m-%d"}}</b><br>수익률 %{customdata[0]}<br>로그수익률 %{customdata[1]}<br>누적 로그수익률 %{customdata[2]}<extra></extra>`,
      },
      {
        type: "scatter",
        mode: "lines",
        x: dates,
        y: dd,
        yaxis: "y2",
        line: { color: c.neg, width: 1.25 },
        fill: "tozeroy",
        fillcolor: c.neg + "26",
        hovertemplate: "낙폭 %{y:.1%}<extra></extra>",
      },
      {
        type: "scatter",
        mode: "markers",
        x: [dates[low]],
        y: [dd[low]],
        yaxis: "y2",
        marker: { color: c.neg, size: 7, line: { color: c.surface, width: 1.5 } },
        hoverinfo: "skip",
      },
    ],
    layout,
    plotConfig(),
  );
  setChartState("chart-cum", "ready");
  return drawn;
}

function renderAnnual(series) {
  const { dates, values } = filterByDate(series.dates, series.rets);
  const rows = annualReturns(dates, values);
  if (!rows.length) {
    Plotly.purge("chart-annual");
    setChartState("chart-annual", "empty", "선택한 기간에 연도별 수익률 데이터가 없습니다.");
    return;
  }
  const c = chartColors();
  const layout = baseLayout(c);
  layout.xaxis = { ...layout.xaxis, type: "category", showgrid: false, tickangle: 0 };
  // 연도가 많으면 5년 간격(…0·…5년)으로만 라벨을 단다.
  if (rows.length > 16) {
    layout.xaxis.tickmode = "linear";
    layout.xaxis.tick0 = Math.max(0, rows.findIndex((r) => Number(r.year) % 5 === 0));
    layout.xaxis.dtick = 5;
  }
  layout.yaxis = { ...layout.yaxis, title: { ...layout.yaxis.title, text: "연간 수익률" }, tickformat: ".0%", zeroline: true };
  layout.bargap = 0.22;
  layout.barcornerradius = 3;
  layout.hovermode = "closest";
  const drawn = Plotly.react(
    "chart-annual",
    [
      {
        type: "bar",
        x: rows.map((r) => r.year),
        y: rows.map((r) => r.ret),
        marker: { color: rows.map((r) => (r.ret >= 0 ? c.pos : c.neg)) },
        customdata: rows.map((r) => fmtPct(r.ret)),
        hovertemplate: "<b>%{x}년</b><br>수익률 %{customdata}<extra></extra>",
      },
    ],
    layout,
    plotConfig(),
  );
  setChartState("chart-annual", "ready");
  return drawn;
}

function quantileRows(rows) {
  const weight = effectiveWeight();
  const col = weight === "vw" ? "ret_vw" : "ret_ew";
  const { start, end } = selectedRange();
  return rows.filter(
    (r) =>
      r.factor === state.factor &&
      r[col] != null &&
      Number.isFinite(r[col]) &&
      (!start || r.date >= start) &&
      (!end || r.date <= end),
  );
}

function renderQuantile(rows) {
  if (MARKET_WEIGHT_ONLY.has(state.factor)) {
    Plotly.purge("chart-quantile");
    setChartState("chart-quantile", "empty", "시장 팩터(RM·RMRF)는 5분위 포트폴리오가 없습니다.");
    return;
  }
  const col = effectiveWeight() === "vw" ? "ret_vw" : "ret_ew";
  const ppy = FREQUENCY_META[state.frequency].periodsPerYear;
  const selected = quantileRows(rows);
  const present = [...new Set(selected.map((r) => r.bucket))];
  const order = [...BUCKETS.filter((b) => present.includes(b)), ...present.filter((b) => !BUCKETS.includes(b)).sort()];
  const stats = order
    .map((bucket) => ({ bucket, s: arithmeticStats(selected.filter((r) => r.bucket === bucket).map((r) => r[col]), ppy) }))
    .filter((x) => x.s);
  if (!stats.length) {
    Plotly.purge("chart-quantile");
    setChartState("chart-quantile", "empty", "선택한 기간에 5분위 데이터가 없습니다.");
    return;
  }
  const c = chartColors();
  const isSharpe = state.qview === "sharpe";
  const y = stats.map((x) => (isSharpe ? x.s.sharpe : x.s.annReturn));
  const layout = baseLayout(c);
  layout.xaxis = { ...layout.xaxis, type: "category", showgrid: false };
  layout.yaxis = {
    ...layout.yaxis,
    title: { ...layout.yaxis.title, text: isSharpe ? "샤프지수" : "연율 수익률" },
    tickformat: isSharpe ? ".2f" : ".0%",
    zeroline: true,
  };
  layout.bargap = 0.35;
  layout.barcornerradius = 4;
  layout.hovermode = "closest";
  const drawn = Plotly.react(
    "chart-quantile",
    [
      {
        type: "bar",
        x: stats.map((x) => x.bucket),
        y,
        marker: { color: stats.map((x) => c.q[BUCKETS.indexOf(x.bucket)] || c.ink2) },
        customdata: stats.map((x) => (isSharpe ? fmtNum(x.s.sharpe) : fmtPct(x.s.annReturn))),
        hovertemplate: `<b>%{x}</b><br>${isSharpe ? "샤프지수" : "연율 수익률"} %{customdata}<extra></extra>`,
      },
    ],
    layout,
    plotConfig(),
  );
  setChartState("chart-quantile", "ready");
  return drawn;
}

// ---------- 성과 요약 표 ----------

// 선택한 주기의 수익률로 계산한다. 월별은 마지막 12·60·120개 관측, 일별은 달력 기준 구간(stats.js).
function renderStatsTable(series) {
  const { dates, rets } = series;
  const daily = state.frequency === "daily";
  const results = daily ? dailyWindowStats(dates, rets) : windowStats(rets);
  const rowsSpec = [
    { label: "수익률", unit: "연율 %", get: (s) => s.annReturn, fmt: (v) => fmtNum(v * 100) },
    { label: "변동성", unit: "연율 %", get: (s) => s.annVol, fmt: (v) => fmtNum(v * 100) },
    { label: "샤프지수", unit: "", get: (s) => s.sharpe, fmt: (v) => fmtNum(v) },
    { label: "MDD", unit: "최대낙폭 %", get: (s) => s.maxDrawdown, fmt: (v) => fmtNum(v * 100) },
  ];
  const tbody = $("#stats-body");
  tbody.replaceChildren(
    ...rowsSpec.map((spec) => {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = spec.label;
      if (spec.unit) {
        const unit = document.createElement("span");
        unit.className = "unit";
        unit.textContent = spec.unit;
        th.append(unit);
      }
      tr.append(th);
      for (const result of results) {
        const td = document.createElement("td");
        const value = result.stats ? spec.get(result.stats) : null;
        if (value == null || !Number.isFinite(value)) {
          td.className = "na";
          td.textContent = "–";
          td.title = result.stats ? "계산할 수 없음" : "관측 기간이 짧아 계산하지 않음";
        } else {
          td.textContent = spec.fmt(value);
          td.dataset.value = String(value);
        }
        td.dataset.window = result.key;
        tr.append(td);
      }
      return tr;
    }),
  );

  for (const result of results) {
    const sub = $(`#stats-table thead th[data-window="${result.key}"] .th-sub`);
    if (!dates.length) {
      sub.textContent = "";
      continue;
    }
    const startDate = daily ? result.startDate : dates[result.months == null ? 0 : Math.max(0, dates.length - result.months)];
    sub.textContent = result.stats ? startDate.slice(0, 7) : "기간 부족";
    if (result.stats) {
      // 물결표는 좁은 화면에서 숨겨 옆 칸과 붙지 않게 한다(styles.css).
      const tilde = document.createElement("span");
      tilde.className = "th-sub-tilde";
      tilde.textContent = "~";
      sub.append(tilde);
    }
  }

  const last = dates.length ? dates[dates.length - 1] : null;
  const title = `${state.factor} · ${WEIGHT_LABEL[effectiveWeight()]}`;
  const basis = `${FREQUENCY_META[state.frequency].label} 수익률 기준`;
  $("#stats-sub").textContent = last ? `${title} · ${basis} · ${last}까지` : `${title} · 데이터 없음`;
  $("#stats-caption").textContent = `${title} 성과 요약 (${basis})`;
}

// ---------- 날짜 컨트롤 ----------

function syncDateBounds(series) {
  const startInput = $("#start-date");
  const endInput = $("#end-date");
  if (!series.dates.length) return;
  const min = series.dates[0];
  const max = series.dates[series.dates.length - 1];
  let { start, end } = state;
  if (!start || start < min || start > max) start = min;
  if (!end || end < min || end > max) end = max;
  if (start > end) {
    start = min;
    end = max;
  }
  state.start = start;
  state.end = end;
  for (const input of [startInput, endInput]) {
    input.min = min;
    input.max = max;
  }
  startInput.value = start;
  endInput.value = end;
}

function syncPresetButtons() {
  $$(".preset-row button").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.years === state.preset)));
}

function selectionTitle(series) {
  const { start, end } = selectedRange();
  const freq = FREQUENCY_META[state.frequency].label;
  const parts = [`<strong>${state.factor}</strong>`, WEIGHT_LABEL[effectiveWeight()], freq];
  if (series.dates.length && start && end) parts.push(`${start} ~ ${end}`);
  return parts.join(" · ");
}

const CHART_LABEL = { cum: "누적 로그수익률 선 차트", annual: "연도별 수익률 막대 차트", quantile: "5분위 포트폴리오 막대 차트" };

// 패널 제목과 차트의 대체 텍스트에 선택한 팩터·기간을 반영한다.
function syncSelectionText() {
  const html = selectionTitle(current.series);
  $$("[data-selection-title]").forEach((el) => (el.innerHTML = html));
  const text = html.replace(/<[^>]+>/g, "");
  for (const [tab, label] of Object.entries(CHART_LABEL)) {
    document.getElementById(`chart-${tab}`).setAttribute("aria-label", `${label}: ${text}`);
  }
}

// ---------- 렌더링 흐름 ----------

let current = { series: null };

async function refresh({ keepDates = true } = {}) {
  const token = ++renderToken;
  if (!keepDates) {
    state.start = null;
    state.end = null;
  }
  const activeChart = `chart-${state.tab}`;
  setChartState(activeChart, "loading", "불러오는 중…");
  try {
    const weight = effectiveWeight();
    $("#stats-table").setAttribute("aria-busy", "true");
    const returns = await loadReturns(state.frequency);
    if (token !== renderToken) return;
    current.series = getSeries(returns, state.factor, weight);
    syncDateBounds(current.series);
    renderStatsTable(current.series);
    $("#stats-table").removeAttribute("aria-busy");
    syncSelectionText();
    prepReveal(activeChart);
    await renderActiveTab(token);
    if (token === renderToken) playReveal(activeChart);
  } catch (error) {
    cancelReveal(activeChart);
    if (token !== renderToken) return;
    console.error(error);
    $("#stats-table").removeAttribute("aria-busy");
    setChartState(activeChart, "error", "데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}

async function renderActiveTab(token = renderToken) {
  if (!current.series) return;
  if (state.tab === "cum") return renderCumulative(current.series);
  if (state.tab === "annual") return renderAnnual(current.series);
  if (MARKET_WEIGHT_ONLY.has(state.factor)) {
    renderQuantile([]);
    return;
  }
  setChartState("chart-quantile", "loading", "불러오는 중…");
  const rows = await loadQuintiles(state.frequency);
  if (token !== renderToken) return;
  return renderQuantile(rows);
}

// 날짜만 바뀐 경우: 데이터는 그대로 두고 화면만 다시 그린다.
function rerenderForDates() {
  if (!current.series) return;
  syncSelectionText();
  renderActiveTab().catch((error) => {
    console.error(error);
    setChartState(`chart-${state.tab}`, "error", "데이터를 불러오지 못했습니다.");
  });
}

// ---------- 이벤트 ----------

function buildFactorControls() {
  const group = $("#factor-group");
  for (const f of FACTORS) {
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "factor";
    input.id = `factor-${f.code}`;
    input.value = f.code;
    input.checked = f.code === state.factor;
    const label = document.createElement("label");
    label.htmlFor = input.id;
    label.textContent = f.code;
    label.title = f.name;
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = ` ${f.name}`;
    label.append(sr);
    group.append(input, label);
  }
}

function syncWeightControls() {
  const marketOnly = MARKET_WEIGHT_ONLY.has(state.factor);
  const ew = $("#weight-ew");
  ew.disabled = marketOnly;
  $(`#weight-${effectiveWeight()}`).checked = true;
  ew.nextElementSibling.title = marketOnly ? "시장 팩터는 시가총액가중만 제공합니다" : "";
  $("#weight-note").hidden = !marketOnly;
  if (marketOnly) ew.setAttribute("aria-describedby", "weight-note");
  else ew.removeAttribute("aria-describedby");
}

function syncFactorNote() {
  const f = FACTORS.find((x) => x.code === state.factor);
  $("#factor-note-title").textContent = `${f.code} · ${f.name}`;
  $("#factor-note-desc").textContent = f.desc;
  $("#factor-note-link").href = `methodology.html#f-${f.code.toLowerCase()}`;
}

function selectTab(tab, focus = false) {
  state.tab = tab;
  $$('[role="tab"]').forEach((btn) => {
    const selected = btn.dataset.tab === tab;
    btn.setAttribute("aria-selected", String(selected));
    btn.tabIndex = selected ? 0 : -1;
    if (selected && focus) btn.focus();
    document.getElementById(btn.getAttribute("aria-controls")).hidden = !selected;
  });
  if (!current.series) return;
  const chartId = `chart-${tab}`;
  prepReveal(chartId);
  syncSelectionText();
  renderActiveTab()
    .then(() => playReveal(chartId))
    .catch((error) => {
      cancelReveal(chartId);
      console.error(error);
      setChartState(chartId, "error", "데이터를 불러오지 못했습니다.");
    });
}

function bindEvents() {
  $("#factor-group").addEventListener("change", (event) => {
    state.factor = event.target.value;
    syncWeightControls();
    syncFactorNote();
    refresh();
  });
  $$('input[name="frequency"]').forEach((input) =>
    input.addEventListener("change", () => {
      state.frequency = input.value;
      refresh();
    }),
  );
  $$('input[name="weight"]').forEach((input) =>
    input.addEventListener("change", () => {
      state.weight = input.value;
      refresh();
    }),
  );
  $$('input[name="qview"]').forEach((input) =>
    input.addEventListener("change", () => {
      state.qview = input.value;
      rerenderForDates();
    }),
  );

  for (const [id, key] of [
    ["#start-date", "start"],
    ["#end-date", "end"],
  ]) {
    $(id).addEventListener("change", (event) => {
      if (!event.target.value) return;
      state[key] = event.target.value;
      state.preset = null;
      syncPresetButtons();
      rerenderForDates();
    });
  }

  $$(".preset-row button").forEach((btn) =>
    btn.addEventListener("click", () => {
      const series = current.series;
      if (!series || !series.dates.length) return;
      const min = series.dates[0];
      const max = series.dates[series.dates.length - 1];
      const years = btn.dataset.years;
      const start = years === "all" ? min : minusYears(max, Number(years));
      state.start = start < min ? min : start;
      state.end = max;
      state.preset = years;
      $("#start-date").value = state.start;
      $("#end-date").value = state.end;
      syncPresetButtons();
      rerenderForDates();
    }),
  );

  const tabs = $$('[role="tab"]');
  tabs.forEach((btn, index) => {
    btn.addEventListener("click", () => selectTab(btn.dataset.tab));
    btn.addEventListener("keydown", (event) => {
      let next = null;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      if (next == null) return;
      event.preventDefault();
      selectTab(tabs[next].dataset.tab, true);
    });
  });

  window.addEventListener("themechange", () => rerenderForDates());
  let lastNarrow = isNarrow();
  window.addEventListener("resize", () => {
    if (isNarrow() !== lastNarrow) {
      lastNarrow = isNarrow();
      rerenderForDates();
    }
  });
}

// 누적 차트에서 드래그로 확대하면 기간 입력도 바뀐다(기존 ff_plot_range 동작).
function bindPlotRange() {
  const el = document.getElementById("chart-cum");
  let bound = false;
  const tryBind = () => {
    if (bound || typeof el.on !== "function") return;
    bound = true;
    el.on("plotly_relayout", (event) => {
      if (!event) return;
      const start = event["xaxis.range[0]"] ?? (event["xaxis.range"] && event["xaxis.range"][0]);
      const end = event["xaxis.range[1]"] ?? (event["xaxis.range"] && event["xaxis.range"][1]);
      if (start && end && current.series && current.series.dates.length) {
        const min = current.series.dates[0];
        const max = current.series.dates[current.series.dates.length - 1];
        const s = String(start).slice(0, 10);
        const e = String(end).slice(0, 10);
        state.start = s < min ? min : s > max ? max : s;
        state.end = e < min ? min : e > max ? max : e;
        state.preset = null;
        $("#start-date").value = state.start;
        $("#end-date").value = state.end;
        syncPresetButtons();
        rerenderForDates();
      } else if (event["xaxis.autorange"]) {
        rerenderForDates();
      }
    });
  };
  // Plotly 는 첫 렌더 후에 .on 을 붙인다.
  new MutationObserver(tryBind).observe(el, { childList: true });
  tryBind();
}

buildFactorControls();
syncWeightControls();
syncFactorNote();
bindEvents();
bindPlotRange();
syncPresetButtons();
refresh();
