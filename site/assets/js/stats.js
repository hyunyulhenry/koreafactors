// 성과 통계 — 기존 Shiny 대시보드(data_sources.compute_stats, dashboard_figures)와 같은 정의.
//
// 연율 수익률 = (Π(1+r))^(연 기간 수 / n) - 1        (기하 연율화, Π(1+r) <= 0 이면 값 없음)
// 연율 변동성 = 표본표준편차(ddof=1) × √(연 기간 수)
// 샤프지수   = 연율 수익률 / 연율 변동성                 (무위험수익률을 빼지 않는다 — 기존 정의 그대로)
// MDD        = 1 에서 출발한 누적자산 곡선의 고점 대비 최대 하락률(음수)

export function performanceStats(rets, periodsPerYear) {
  const n = rets.length;
  if (n === 0) return null;
  let gross = 1;
  let sum = 0;
  for (const r of rets) {
    gross *= 1 + r;
    sum += r;
  }
  const annReturn = gross <= 0 ? null : Math.pow(gross, periodsPerYear / n) - 1;

  let annVol = null;
  if (n > 1) {
    const mean = sum / n;
    let ss = 0;
    for (const r of rets) ss += (r - mean) ** 2;
    annVol = Math.sqrt(ss / (n - 1)) * Math.sqrt(periodsPerYear);
  }

  const sharpe = annReturn != null && annVol ? annReturn / annVol : null;

  let wealth = 1;
  let peak = 1;
  let maxDrawdown = 0;
  for (const r of rets) {
    wealth *= 1 + r;
    if (wealth > peak) peak = wealth;
    const dd = wealth / peak - 1;
    if (dd < maxDrawdown) maxDrawdown = dd;
  }

  return { annReturn, annVol, sharpe, maxDrawdown, n };
}

// 통계표 기간: 마지막 관측월부터 거꾸로 센 월 수. null = 전체 표본.
export const STAT_WINDOWS = [
  { key: "1y", label: "최근 1년", months: 12 },
  { key: "5y", label: "최근 5년", months: 60 },
  { key: "10y", label: "최근 10년", months: 120 },
  { key: "full", label: "전체", months: null },
];

// 월별 수익률 배열로 4개 기간 통계. 관측 수가 기간보다 짧으면 null.
export function windowStats(monthlyRets) {
  return STAT_WINDOWS.map((w) => {
    if (w.months != null && monthlyRets.length < w.months) return { ...w, stats: null };
    const rets = w.months == null ? monthlyRets : monthlyRets.slice(-w.months);
    return { ...w, stats: performanceStats(rets, 12) };
  });
}

// 일별 수익률로 4개 기간 통계. 구간과 경과 연수를 월별 통계와 같게 맞춘다.
//   구간      = 월별 구간(마지막 n개월, 진행 중인 마지막 달도 1개월로 셈)의 첫 달 1일 이후 일별 관측 전부
//   경과 연수 = n / 12 (월별과 같은 규칙. 그래서 시장 수익률 RM 의 연율 수익률은 월별과 같다)
//   연 기간 수 = 일별 관측 수 / 경과 연수   (252일 같은 고정값을 쓰지 않는다 — 1998년까지는 토요일 거래가 있었다)
// 월별 관측 수가 n 보다 적으면 null.
export function dailyWindowStats(dates, rets, monthlyDates) {
  const m = monthlyDates.length;
  return STAT_WINDOWS.map((w) => {
    const months = w.months ?? m;
    if (m === 0 || m < months) return { ...w, stats: null, startDate: null };
    const firstDay = `${monthlyDates[m - months].slice(0, 7)}-01`;
    const from = lowerBound(dates, firstDay);
    if (from >= dates.length) return { ...w, stats: null, startDate: null };
    const window = rets.slice(from);
    return { ...w, stats: performanceStats(window, window.length / (months / 12)), startDate: dates[from] };
  });
}

// 정렬된 날짜 문자열 배열에서 value 이상인 첫 위치.
function lowerBound(sorted, value) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// 5분위 막대용 — 기존 quantile_stats_frame 과 같은 산술 연율화(평균 × 연 기간 수).
export function arithmeticStats(rets, periodsPerYear) {
  const n = rets.length;
  if (n === 0) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / n;
  const annReturn = mean * periodsPerYear;
  let annVol = null;
  if (n > 1) {
    let ss = 0;
    for (const r of rets) ss += (r - mean) ** 2;
    annVol = Math.sqrt(ss / (n - 1)) * Math.sqrt(periodsPerYear);
  }
  const sharpe = annVol ? annReturn / annVol : null;
  return { annReturn, annVol, sharpe };
}

// 연도별 복리 수익률 — 기존 annual_returns.
export function annualReturns(dates, rets) {
  const byYear = new Map();
  dates.forEach((d, i) => {
    const year = d.slice(0, 4);
    byYear.set(year, (byYear.get(year) ?? 1) * (1 + rets[i]));
  });
  return [...byYear.entries()].map(([year, gross]) => ({ year, ret: gross - 1 }));
}

// 누적 로그수익률 — 기존 cumulative_frame: 첫 관측점을 0 으로 맞춘다.
export function cumulativeLog(rets) {
  const out = new Array(rets.length);
  let acc = 0;
  let base = null;
  rets.forEach((r, i) => {
    const lr = r > -1 ? Math.log1p(r) : 0;
    acc += lr;
    if (base == null) base = acc;
    out[i] = acc - base;
  });
  return out;
}
