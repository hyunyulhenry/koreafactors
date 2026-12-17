// parquet 읽기 — 파일 전체를 한 번 받아 브라우저에서 해독하고, 같은 페이지 안에서는 캐시한다.
import { parquetReadObjects } from "../../vendor/hyparquet/index.js";
import { decompress as decompressZstd } from "../../vendor/fzstd/index.js";
import { DATASETS } from "./config.js";

const compressors = {
  ZSTD: (input, outputLength) => decompressZstd(input, new Uint8Array(outputLength)),
};

const cache = new Map();

export const FREQUENCY_META = {
  monthly: { dateCol: "eom", periodsPerYear: 12, label: "월별" },
  daily: { dateCol: "date", periodsPerYear: 252, label: "일별" },
};

// 기존 대시보드의 DATA_FACTORS 와 같다(MKT 등 다른 행은 버린다).
const DATA_FACTORS = new Set(["RM", "RF", "RMRF", "SMB", "HML", "MOM", "RMW", "CMA"]);

async function readParquet(name, columns) {
  const url = DATASETS[name];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`데이터를 불러오지 못했습니다 (${response.status}): ${name}`);
  const file = await response.arrayBuffer();
  return parquetReadObjects({ file, columns, compressors });
}

function cached(key, loader) {
  if (!cache.has(key)) {
    const promise = loader().catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, promise);
  }
  return cache.get(key);
}

function seriesKey(factor, weight) {
  return `${factor}|${weight}`;
}

// 팩터 수익률: Map("FACTOR|weight" -> { dates: string[], rets: number[] }), 날짜 오름차순.
export function loadReturns(frequency) {
  return cached(`returns_${frequency}`, async () => {
    const dateCol = FREQUENCY_META[frequency].dateCol;
    const rows = await readParquet(`returns_${frequency}`, [dateCol, "factor", "weight", "ret"]);
    const groups = new Map();
    for (const row of rows) {
      const factor = String(row.factor).toUpperCase();
      const ret = Number(row.ret);
      const date = row[dateCol];
      if (!DATA_FACTORS.has(factor) || !date || row.weight == null || !Number.isFinite(ret)) continue;
      const key = seriesKey(factor, String(row.weight).toLowerCase());
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push([String(date).slice(0, 10), ret]);
    }
    const series = new Map();
    for (const [key, pairs] of groups) {
      pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      series.set(key, { dates: pairs.map((p) => p[0]), rets: pairs.map((p) => p[1]) });
    }
    return series;
  });
}

export function getSeries(seriesMap, factor, weight) {
  return seriesMap.get(seriesKey(factor, weight)) || { dates: [], rets: [] };
}

// 버킷 포트폴리오 수익률(kind: "quintile" | "portfolio"): 행 배열 { date, factor, bucket, ret_vw, ret_ew, n_stocks }.
export function loadBuckets(kind, frequency) {
  return cached(`${kind}_${frequency}`, async () => {
    const dateCol = FREQUENCY_META[frequency].dateCol;
    const rows = await readParquet(`${kind}_returns_${frequency}`, [
      dateCol,
      "factor",
      "bucket",
      "ret_vw",
      "ret_ew",
      "n_stocks",
    ]);
    const out = [];
    for (const row of rows) {
      const factor = String(row.factor).toUpperCase();
      if (!DATA_FACTORS.has(factor) || !row[dateCol]) continue;
      out.push({
        date: String(row[dateCol]).slice(0, 10),
        factor,
        bucket: String(row.bucket),
        ret_vw: row.ret_vw == null ? null : Number(row.ret_vw),
        ret_ew: row.ret_ew == null ? null : Number(row.ret_ew),
        n_stocks: row.n_stocks == null ? null : Number(row.n_stocks),
      });
    }
    out.sort((a, b) => (a.bucket < b.bucket ? -1 : a.bucket > b.bucket ? 1 : a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return out;
  });
}
