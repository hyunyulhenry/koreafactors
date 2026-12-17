"""GitHub Discussions 글을 사이트용 JSON 으로 내려받는다.

- Announcements → site/news.json   (공지: 업데이트 페이지·소개)
- Q&A           → site/qna.json    (질문 페이지)
- Ideas         → site/requests.json (데이터 요청 페이지)
공지는 저장소 관리자만 쓸 수 있다. 공지 본문에 `날짜: YYYY-MM-DD` 한 줄이 있으면 그 날짜를, 없으면 글을 쓴 날짜를 쓴다.
GitHub Actions(.github/workflows/news.yml)가 글·댓글이 바뀔 때마다 이 스크립트를 돌린다.
로컬에서는 `gh auth login` 이 되어 있으면 토큰을 자동으로 쓴다.
"""
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

OWNER, REPO = "hyunyulhenry", "koreafactors"
SITE = Path(__file__).resolve().parent.parent / "site"
FEEDS = {"Announcements": "news.json", "Q&A": "qna.json", "Ideas": "requests.json"}
QUERY = """
query($owner:String!, $repo:String!) {
  repository(owner:$owner, name:$repo) {
    discussions(first: 100, orderBy: {field: CREATED_AT, direction: DESC}) {
      nodes { title body url createdAt upvoteCount isAnswered author { login } comments { totalCount } category { name } }
    }
  }
}
"""


def token() -> str:
    t = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if t:
        return t
    return subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, check=True).stdout.strip()


def fetch() -> list[dict]:
    body = json.dumps({"query": QUERY, "variables": {"owner": OWNER, "repo": REPO}}).encode()
    req = urllib.request.Request(
        "https://api.github.com/graphql",
        data=body,
        headers={"Authorization": f"bearer {token()}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    if "errors" in data:
        raise RuntimeError(data["errors"])
    return data["data"]["repository"]["discussions"]["nodes"]


def summarize(body: str) -> str:
    first = next((p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()), "")
    return re.sub(r"\s+", " ", re.sub(r"[#*`>\[\]]|\(http[^)]*\)", "", first)).strip()[:200]


def to_item(d: dict) -> dict:
    body = d["body"] or ""
    m = re.search(r"^\s*날짜:\s*(\d{4}-\d{2}-\d{2})\s*$", body, re.M)
    date = m.group(1) if m else d["createdAt"][:10]
    body = re.sub(r"^\s*날짜:.*$", "", body, flags=re.M).strip()
    return {
        "date": date,
        "title": d["title"],
        "summary": summarize(body),
        "url": d["url"],
        "author": (d["author"] or {}).get("login", ""),
        "comments": d["comments"]["totalCount"],
        "answered": bool(d["isAnswered"]),
        "votes": d["upvoteCount"],
    }


def write_if_changed(path: Path, items: list[dict]) -> None:
    text = json.dumps(items, ensure_ascii=False, indent=2) + "\n"
    if path.exists() and path.read_text() == text:
        print(f"{path.name}: 변경 없음")
        return
    path.write_text(text)
    print(f"{path.name}: 갱신 {len(items)}건")


def main() -> int:
    nodes = fetch()
    for category, filename in FEEDS.items():
        items = [to_item(d) for d in nodes if d["category"]["name"] == category]
        items.sort(key=lambda x: x["date"], reverse=True)
        if category == "Announcements" and not items:
            print("공지가 없어 news.json 을 바꾸지 않는다.")
            continue
        write_if_changed(SITE / filename, items)
    return 0


if __name__ == "__main__":
    sys.exit(main())
