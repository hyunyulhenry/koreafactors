// 팩터 수익률 화면 — 기존 Shiny 대시보드(dashboard_server.py)의 동작을 브라우저에서 재현한다.
import { FREQUENCY_META, getSeries, loadBuckets, loadReturns } from "./data.js";
import { annualReturns, arithmeticStats, cumulativeLog, windowStats } from "./stats.js";

const FACTORS = [
  { code: "RM", name: "시장 수익률(코스피)" },
  { code: "RMRF", name: "시장 초과수익률" },
  { code: "SMB", name: "사이즈" },
  { code: "HML", name: "가치" },
  { code: "MOM", name: "모멘텀" },
  { code: "RMW", name: "수익성" },
  { code: "CMA", name: "투자" },
];
const MARKET_WEIGHT_ONLY = new Set(["RM", "RMRF"]);
const RMRF_COMPONENTS = ["RMRF", "RM", "RF"];
const BUCKETS = ["Q1", "Q2", "Q3", "Q4", "Q5"];
const WEIGHT_LABEL = { vw: "가치가중", ew: "동일가중" };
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
    tickfont: { color: c.ink2, size: 11.5 },
    title: { font: { color: c.ink2, size: 12 } },
    automargin: true,
  };
  return {
    paper_bgcolor: c.surface,
    plot_bgcolor: c.surface,
    font: { family: font, color: c.ink2, size: 12 },
    margin: isNarrow() ? { l: 8, r: 8, t: 8, b: 8 } : { l: 12, r: 16, t: 10, b: 10 },
    hoverlabel: {
      bgcolor: c.surface,
      bordercolor: c.axis,
      font: { family: font, color: c.ink, size: 12.5 },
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

function setChartState(chartId, stateName, message) {
  const box = document.getElementById(chartId).closest(".chart-box");
  box.dataset.state = stateName;
  if (message) $(".status-text", box).textContent = message;
}

// ---------- 차트 ----------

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
    showspikes: true,
    spikemode: "across",
    spikesnap: "cursor",
    spikecolor: c.axis,
    spikethickness: 1,
    spikedash: "solid",
  };
  layout.yaxis = { ...layout.yaxis, title: { ...layout.yaxis.title, text: "누적 로그수익률" }, tickformat: ".2f" };
  layout.hovermode = "x";
  Plotly.react(
    "chart-cum",
    [
      {
        type: "scatter",
        mode: "lines",
        x: dates,
        y: cum,
        line: { color: c.series, width: 2 },
        customdata: custom,
        hovertemplate:
          "<b>%{x|%Y-%m-%d}</b><br>수익률 %{customdata[0]}<br>로그수익률 %{customdata[1]}<br>누적 로그수익률 %{customdata[2]}<extra></extra>",
      },
    ],
    layout,
    PLOT_CONFIG,
  );
  setChartState("chart-cum", "ready");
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
  layout.xaxis = { ...layout.xaxis, type: "category", showgrid: false, tickangle: rows.length > 16 ? -45 : 0 };
  layout.yaxis = { ...layout.yaxis, title: { ...layout.yaxis.title, text: "연간 수익률" }, tickformat: ".0%", zeroline: true };
  layout.bargap = 0.22;
  layout.barcornerradius = 3;
  layout.hovermode = "closest";
  Plotly.react(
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
    PLOT_CONFIG,
  );
  setChartState("chart-annual", "ready");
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
  Plotly.react(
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
    PLOT_CONFIG,
  );
  setChartState("chart-quantile", "ready");
}

// ---------- 성과 요약 표 ----------

function renderStatsTable(monthlySeries) {
  const rets = monthlySeries.rets;
  const dates = monthlySeries.dates;
  const results = windowStats(rets);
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
    const startIdx = result.months == null ? 0 : Math.max(0, dates.length - result.months);
    sub.textContent = result.stats ? `${dates[startIdx].slice(0, 7)} ~ ${dates[dates.length - 1].slice(0, 7)}` : "기간 부족";
  }

  const last = dates.length ? dates[dates.length - 1] : null;
  const title = `${state.factor} · ${WEIGHT_LABEL[effectiveWeight()]}`;
  $("#stats-sub").textContent = last ? `${title} · 월별 수익률 기준 · ${last}까지` : `${title} · 데이터 없음`;
  $("#stats-caption").textContent = `${title} 성과 요약 (월별 수익률 기준)`;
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

// ---------- 렌더링 흐름 ----------

let current = { series: null, monthly: null, quintiles: null };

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
    const [returns, monthly] = await Promise.all([loadReturns(state.frequency), loadReturns("monthly")]);
    if (token !== renderToken) return;
    current.series = getSeries(returns, state.factor, weight);
    current.monthly = getSeries(monthly, state.factor, weight);
    syncDateBounds(current.series);
    renderStatsTable(current.monthly);
    $$("[data-selection-title]").forEach((el) => (el.innerHTML = selectionTitle(current.series)));
    await renderActiveTab(token);
  } catch (error) {
    if (token !== renderToken) return;
    console.error(error);
    setChartState(activeChart, "error", "데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}

async function renderActiveTab(token = renderToken) {
  if (!current.series) return;
  if (state.tab === "cum") renderCumulative(current.series);
  else if (state.tab === "annual") renderAnnual(current.series);
  else {
    if (MARKET_WEIGHT_ONLY.has(state.factor)) {
      renderQuantile([]);
      return;
    }
    setChartState("chart-quantile", "loading", "불러오는 중…");
    const rows = await loadBuckets("quintile", state.frequency);
    if (token !== renderToken) return;
    renderQuantile(rows);
  }
}

// 날짜만 바뀐 경우: 데이터는 그대로 두고 화면만 다시 그린다.
function rerenderForDates() {
  if (!current.series) return;
  $$("[data-selection-title]").forEach((el) => (el.innerHTML = selectionTitle(current.series)));
  renderActiveTab().catch((error) => {
    console.error(error);
    setChartState(`chart-${state.tab}`, "error", "데이터를 불러오지 못했습니다.");
  });
}

// ---------- CSV (기존 download_bundle 과 같은 구성) ----------

function csvCell(value) {
  if (value == null || (typeof value === "number" && !Number.isFinite(value))) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function buildCsv() {
  const frequency = state.frequency;
  const weight = effectiveWeight();
  const factor = state.factor;
  const returns = await loadReturns(frequency);
  const columns = ["section", "date", "year", "frequency", "factor", "bucket", "weight", "ret", "n_stocks"];
  const rows = [];

  const components = factor === "RMRF" ? RMRF_COMPONENTS : [factor];
  const filtered = components.map((code) => {
    const s = getSeries(returns, code, weight);
    const f = filterByDate(s.dates, s.rets);
    return { code, dates: f.dates, rets: f.values };
  });
  for (const s of filtered) {
    s.dates.forEach((d, i) =>
      rows.push({ section: "returns", date: d, year: Number(d.slice(0, 4)), frequency, factor: s.code, weight, ret: s.rets[i] }),
    );
  }
  for (const s of filtered) {
    for (const a of annualReturns(s.dates, s.rets)) {
      rows.push({ section: "annual_returns", year: Number(a.year), frequency, factor: s.code, weight, ret: a.ret });
    }
  }
  if (!MARKET_WEIGHT_ONLY.has(factor)) {
    const col = weight === "vw" ? "ret_vw" : "ret_ew";
    const [construction, quintile] = await Promise.all([
      loadBuckets("portfolio", frequency),
      loadBuckets("quintile", frequency),
    ]);
    for (const [section, source] of [
      ["construction_bucket_returns", construction],
      ["quintile_bucket_returns", quintile],
    ]) {
      for (const r of quantileRows(source)) {
        rows.push({
          section,
          date: r.date,
          year: Number(r.date.slice(0, 4)),
          frequency,
          factor: r.factor,
          bucket: r.bucket,
          weight,
          ret: r[col],
          n_stocks: r.n_stocks,
        });
      }
    }
  }
  const lines = [columns.join(","), ...rows.map((row) => columns.map((col) => csvCell(row[col])).join(","))];
  return { text: "﻿" + lines.join("\n") + "\n", filename: `kimchi_${frequency}_${factor}_${weight}_all.csv` };
}

async function downloadCsv(button) {
  const label = $("span", button);
  const original = label.textContent;
  button.disabled = true;
  label.textContent = "준비 중…";
  try {
    const { text, filename } = await buildCsv();
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error(error);
    alert("CSV 를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    button.disabled = false;
    label.textContent = original;
  }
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
  ew.nextElementSibling.title = marketOnly ? "시장 팩터는 가치가중만 제공합니다" : "";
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
  rerenderForDates();
}

function bindEvents() {
  $("#factor-group").addEventListener("change", (event) => {
    state.factor = event.target.value;
    syncWeightControls();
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

  $("#download-csv").addEventListener("click", (event) => downloadCsv(event.currentTarget));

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
bindEvents();
bindPlotRange();
syncPresetButtons();
refresh();
