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

// 일별 수익률로 4개 기간 통계. 연율화는 252일 가정 대신 실제 관측 수와 실제 경과 연수로 한다
// (1998년까지 토요일 거래가 있어 연간 거래일 수가 해마다 다르다).
//   경과 연수 = (마지막 관측일 - 기준일) / 365.25
//   기준일    = 구간 첫 수익률 바로 앞 관측일(월별에서 n개월 = n/12년으로 세는 것과 같은 방식).
//               전체 구간의 첫 수익률은 앞 관측일이 없으므로 평균 관측 간격만큼 앞으로 잡는다.
//   연 기간 수 = 관측 수 / 경과 연수
// 최근 1·5·10년은 달력 기준: 마지막 관측일에서 12·60·120개월 전 날짜의 다음 날부터. 그 날짜 이전 관측이 없으면 null.
export function dailyWindowStats(dates, rets) {
  const n = dates.length;
  const last = n ? dates[n - 1] : null;
  return STAT_WINDOWS.map((w) => {
    if (!n) return { ...w, stats: null, startDate: null };
    let from = 0;
    if (w.months != null) {
      const cutoff = shiftMonths(last, -w.months);
      if (dates[0] > cutoff) return { ...w, stats: null, startDate: null };
      from = upperBound(dates, cutoff);
    }
    const count = n - from;
    if (count === 0) return { ...w, stats: null, startDate: null };
    const base =
      from > 0
        ? dayNumber(dates[from - 1])
        : count > 1
          ? dayNumber(dates[0]) - (dayNumber(last) - dayNumber(dates[0])) / (count - 1)
          : null;
    if (base == null) return { ...w, stats: null, startDate: dates[from] };
    const years = (dayNumber(last) - base) / 365.25;
    return { ...w, stats: performanceStats(rets.slice(from), count / years), startDate: dates[from] };
  });
}

// "YYYY-MM-DD" 에 달 수를 더한다. 없는 날(예: 2월 30일)은 그 달 말일로 맞춘다(pandas DateOffset 과 같음).
function shiftMonths(isoDate, months) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12;
  const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${String(ny).padStart(4, "0")}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

function dayNumber(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

// 정렬된 날짜 문자열 배열에서 value 보다 큰 첫 위치.
function upperBound(sorted, value) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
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
