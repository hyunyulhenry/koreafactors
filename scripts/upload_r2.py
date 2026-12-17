"""데이터 파일(parquet·CSV)을 Cloudflare R2 버킷의 ff/ 경로에 올린다.

사용:
    python scripts/upload_r2.py --check                      # 접속만 확인(업로드 안 함)
    python scripts/upload_r2.py --data-dir <폴더> --dry-run  # 올릴 목록만 출력
    python scripts/upload_r2.py --data-dir <폴더>            # 업로드
    python scripts/upload_r2.py --data-dir <폴더> --make-csv # parquet 에서 CSV 를 만들어 함께 업로드

--data-dir 은 ff/ 폴더가 들어 있는 상위 폴더(예: .../koreafactors_data)다.
접속 정보는 저장소 루트의 .env(R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID,
R2_SECRET_ACCESS_KEY)에서 읽고, 값은 어디에도 출력하지 않는다.
올리는 파일 이름 목록은 site/assets/js/config.js 의 FILES 와 같게 둔다.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import boto3
from botocore.config import Config

ROOT = Path(__file__).resolve().parent.parent
NAMES = [
    "returns_monthly",
    "returns_daily",
    "portfolio_returns_monthly",
    "portfolio_returns_daily",
    "quintile_returns_monthly",
    "quintile_returns_daily",
    "stats_monthly",
]
CONTENT_TYPES = {
    ".parquet": "application/octet-stream",
    ".csv": "text/csv; charset=utf-8",
}
CACHE_CONTROL = "public, max-age=300"


def make_csv(data_dir: Path) -> None:
    """ff/<이름>.parquet 와 같은 이름의 .csv 를 ff/ 에 만든다(UTF-8, 날짜는 ISO 문자열 그대로)."""
    import pandas as pd

    for name in NAMES:
        src = data_dir / "ff" / f"{name}.parquet"
        if not src.exists():
            sys.exit(f"파일 없음: {src}")
        df = pd.read_parquet(src)
        for col in df.columns:
            # 종목 수처럼 정수인데 float 로 저장된 열은 정수(빈칸 허용)로 쓴다
            if col == "n_stocks" and df[col].dtype.kind == "f":
                df[col] = df[col].astype("Int64")
        df.to_csv(src.with_suffix(".csv"), index=False, encoding="utf-8")


def check_parquet(path: Path) -> None:
    """빈 파일·0행 데이터로 운영 데이터를 덮어쓰지 않도록 올리기 전에 점검한다."""
    import pyarrow.parquet as pq

    rows = pq.ParquetFile(path).metadata.num_rows
    if rows == 0:
        sys.exit(f"0행 parquet 는 올리지 않는다: {path}")


def load_env(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def client_and_bucket():
    env = load_env(ROOT / ".env")
    missing = [k for k in ("R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY") if not env.get(k)]
    if missing:
        sys.exit(f".env 에 값이 없다: {', '.join(missing)}")
    s3 = boto3.client(
        "s3",
        endpoint_url=f"https://{env['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
        aws_access_key_id=env["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
        config=Config(retries={"max_attempts": 4, "mode": "standard"}),
    )
    return s3, env["R2_BUCKET"]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", type=Path)
    ap.add_argument("--check", action="store_true", help="접속·버킷 확인만")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--make-csv", action="store_true", help="parquet 에서 CSV 를 만들어 함께 올림")
    args = ap.parse_args()

    s3, bucket = client_and_bucket()
    s3.head_bucket(Bucket=bucket)
    print(f"접속 OK, 버킷 확인: {bucket}")
    if args.check:
        return 0
    if not args.data_dir:
        sys.exit("--data-dir 가 필요하다")

    if args.make_csv:
        make_csv(args.data_dir)
    files = []
    for name in NAMES:
        for ext in (".parquet", ".csv"):
            path = args.data_dir / "ff" / f"{name}{ext}"
            if not path.exists():
                sys.exit(f"파일 없음: {path}")
            if ext == ".parquet":
                check_parquet(path)
            files.append((path, f"ff/{name}{ext}", ext))

    for path, key, ext in files:
        size = path.stat().st_size / 1e6
        if args.dry_run:
            print(f"[dry-run] {key}  {size:.2f} MB")
            continue
        s3.upload_file(
            str(path), bucket, key,
            ExtraArgs={"ContentType": CONTENT_TYPES[ext], "CacheControl": CACHE_CONTROL},
        )
        print(f"업로드 {key}  {size:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
