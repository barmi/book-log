#!/usr/bin/env python3
"""Build data/books.json, books/README.md, and README.md from books/**/*.md.

Optional `--organize` moves Markdown files into canonical paths:
  - DONE        -> books/<YYYY>/<YYYY-MM-DD>-<ISBN>.md
  - READING     -> books/reading/<YYYY-MM-DD>-<ISBN>.md
  - NOT_STARTED -> books/backlog/<ISBN>.md
  - GIVE_UP     -> books/dropped/<YYYY-MM-DD>-<ISBN>.md
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

KST = timezone(timedelta(hours=9))

STATUS_ORDER = {
    "READING": 0,
    "DONE": 1,
    "NOT_STARTED": 2,
    "GIVE_UP": 3,
}

STATUS_LABELS = {
    "DONE": "완독",
    "READING": "읽는 중",
    "NOT_STARTED": "읽기 전",
    "GIVE_UP": "중단",
}

BOOK_TYPE_LABELS = {
    "audioBook": "오디오북",
    "eBook": "전자책",
    "paperBook": "종이책",
}

README_START = "<!-- BOOK_LOG_STATS:START -->"
README_END = "<!-- BOOK_LOG_STATS:END -->"


def strip_inline_comment(value: str) -> str:
    """Strip unquoted YAML inline comments like `eBook # comment`."""
    in_single = False
    in_double = False
    escaped = False
    for idx, ch in enumerate(value):
        if escaped:
            escaped = False
            continue
        if ch == "\\" and in_double:
            escaped = True
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            if idx == 0 or value[idx - 1].isspace():
                return value[:idx].rstrip()
    return value.strip()


def split_inline_list(text: str) -> list[str]:
    parts: list[str] = []
    buf: list[str] = []
    in_single = False
    in_double = False
    escaped = False
    for ch in text:
        if escaped:
            buf.append(ch)
            escaped = False
            continue
        if ch == "\\" and in_double:
            buf.append(ch)
            escaped = True
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
            buf.append(ch)
        elif ch == '"' and not in_single:
            in_double = not in_double
            buf.append(ch)
        elif ch == "," and not in_single and not in_double:
            parts.append("".join(buf).strip())
            buf = []
        else:
            buf.append(ch)
    if buf:
        parts.append("".join(buf).strip())
    return parts


def parse_scalar(raw: str) -> Any:
    val = strip_inline_comment(raw).strip()
    if not val or val in ("null", "Null", "NULL", "~"):
        return None
    if val == "[]":
        return []
    if val.startswith("[") and val.endswith("]"):
        inner = val[1:-1].strip()
        if not inner:
            return []
        return [parse_scalar(part) for part in split_inline_list(inner)]
    if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
        quote = val[0]
        inner = val[1:-1]
        if quote == '"':
            inner = inner.replace('\\"', '"').replace("\\\\", "\\")
        else:
            inner = inner.replace("''", "'")
        return inner
    if val in ("true", "True"):
        return True
    if val in ("false", "False"):
        return False
    if re.fullmatch(r"-?\d+", val):
        return int(val)
    if re.fullmatch(r"-?\d+\.\d+", val):
        return float(val)
    return val


def parse_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n?(.*)$", text, flags=re.DOTALL)
    if not match:
        return {}, text.strip()

    fm_text, body = match.group(1), match.group(2).strip()
    data: dict[str, Any] = {}
    current_list_key: str | None = None

    for line in fm_text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue

        list_match = re.match(r"^\s+-\s+(.*)$", line)
        if list_match and current_list_key is not None:
            item = parse_scalar(list_match.group(1))
            if item is not None and item != "":
                data[current_list_key].append(item)
            continue

        kv_match = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*)$", line)
        if not kv_match:
            continue

        key = kv_match.group(1)
        raw_val = strip_inline_comment(kv_match.group(2))
        if raw_val == "":
            data[key] = []
            current_list_key = key
        else:
            data[key] = parse_scalar(raw_val)
            current_list_key = None

    list_fields = {"authors", "translators", "tags", "collections"}
    for key, val in list(data.items()):
        if key not in list_fields and val == []:
            data[key] = None

    return data, body


def split_body_sections(body: str) -> tuple[str, str]:
    """Split Markdown body into (notes, description) using optional `## 책 소개` heading."""
    if not body:
        return "", ""

    desc_match = re.search(r"(?:^|\n)##\s+책\s*소개\s*\n", body)
    if desc_match:
        before = body[: desc_match.start()].strip()
        after = body[desc_match.end() :].strip()
        next_h2 = re.search(r"\n##\s+", after)
        if next_h2:
            description = after[: next_h2.start()].strip()
            trailing = after[next_h2.start() :].strip()
            notes_raw = "\n\n".join(part for part in [before, trailing] if part)
        else:
            description = after
            notes_raw = before
    else:
        notes_raw = body
        description = ""

    notes_clean = re.sub(r"^##\s+(?:메모|한줄평|감상)(?:\s*/\s*메모)?\s*\n+", "", notes_raw).strip()
    return notes_clean, description


def as_str_list(value: Any) -> list[str]:
    if not value:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    return [str(value).strip()]


def as_optional_str(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def make_book_identifier(isbn: str | None, title: str) -> str:
    digits = re.sub(r"[^0-9Xx]", "", isbn or "").upper()
    if digits:
        return digits
    ascii_slug = re.sub(r"[^a-zA-Z0-9]+", "-", title).strip("-").lower()
    if ascii_slug:
        return ascii_slug[:40]
    digest = hashlib.sha1(title.encode("utf-8")).hexdigest()[:10]
    return f"book-{digest}"


def canonical_relative_path(
    status: str,
    start_date: str | None,
    end_date: str | None,
    isbn: str | None,
    title: str,
) -> Path:
    ident = make_book_identifier(isbn, title)
    if status == "DONE":
        date_str = end_date or start_date
        folder = date_str[:4] if date_str and len(date_str) >= 4 else "undated"
        filename = f"{date_str}-{ident}.md" if date_str else f"{ident}.md"
        return Path(folder) / filename
    if status == "READING":
        filename = f"{start_date}-{ident}.md" if start_date else f"{ident}.md"
        return Path("reading") / filename
    if status == "GIVE_UP":
        date_str = end_date or start_date
        filename = f"{date_str}-{ident}.md" if date_str else f"{ident}.md"
        return Path("dropped") / filename
    return Path("backlog") / f"{ident}.md"


def iter_book_markdown_files(books_dir: Path) -> list[Path]:
    files: list[Path] = []
    for path in sorted(books_dir.rglob("*.md")):
        rel = path.relative_to(books_dir)
        if any(part.startswith("_") or part.startswith(".") for part in rel.parts):
            continue
        if path.name.lower() == "readme.md":
            continue
        files.append(path)
    return files


def organize_markdown_files(repo_root: Path) -> int:
    books_dir = repo_root / "books"
    moved = 0
    for md_path in iter_book_markdown_files(books_dir):
        fm, _ = parse_frontmatter(md_path.read_text(encoding="utf-8"))
        title = as_optional_str(fm.get("title")) or md_path.stem
        status = as_optional_str(fm.get("status")) or "NOT_STARTED"
        start_date = as_optional_str(fm.get("startDate"))
        end_date = as_optional_str(fm.get("endDate"))
        isbn = as_optional_str(fm.get("isbn"))

        rel_target = canonical_relative_path(status, start_date, end_date, isbn, title)
        target = books_dir / rel_target
        if target == md_path:
            continue

        suffix = 2
        while target.exists() and target != md_path:
            target = target.with_name(f"{rel_target.stem}-{suffix}.md")
            suffix += 1

        target.parent.mkdir(parents=True, exist_ok=True)
        md_path.rename(target)
        moved += 1

    # Remove empty subdirectories under books/
    for subdir in sorted(books_dir.rglob("*"), reverse=True):
        if subdir.is_dir() and not any(subdir.iterdir()):
            subdir.rmdir()

    return moved


def build_from_markdown(repo_root: Path) -> dict:
    books_dir = repo_root / "books"
    md_files = iter_book_markdown_files(books_dir)

    books: list[dict] = []
    counts_by_status: Counter[str] = Counter()
    counts_by_type: Counter[str] = Counter()
    counts_by_year: Counter[str] = Counter()
    all_dates: list[str] = []

    for md_path in md_files:
        fm, body = parse_frontmatter(md_path.read_text(encoding="utf-8"))
        title = as_optional_str(fm.get("title")) or md_path.stem
        status = as_optional_str(fm.get("status")) or "NOT_STARTED"
        if status not in STATUS_ORDER:
            raise ValueError(
                f"{md_path.relative_to(repo_root)}: invalid status '{status}' "
                "(expected DONE|READING|NOT_STARTED|GIVE_UP)"
            )

        book_type = as_optional_str(fm.get("bookType")) or "paperBook"
        start_date = as_optional_str(fm.get("startDate"))
        end_date = as_optional_str(fm.get("endDate"))
        if start_date:
            all_dates.append(start_date)
        if end_date:
            all_dates.append(end_date)

        year = None
        if status == "DONE" and end_date and len(end_date) >= 4:
            year = end_date[:4]
            counts_by_year[year] += 1
        elif start_date and len(start_date) >= 4:
            year = start_date[:4]

        counts_by_status[status] += 1
        counts_by_type[book_type] += 1

        pages_val = fm.get("pages")
        pages = int(pages_val) if isinstance(pages_val, (int, float)) and pages_val > 0 else None

        star_val = fm.get("star")
        star = float(star_val) if isinstance(star_val, (int, float)) and star_val > 0 else None

        notes, description = split_body_sections(body)
        if not description and fm.get("description"):
            description = str(fm["description"]).strip()

        rel_from_repo = md_path.relative_to(repo_root).as_posix()
        isbn = as_optional_str(fm.get("isbn")) or ""

        books.append(
            {
                "id": isbn or md_path.stem,
                "sourcePath": rel_from_repo,
                "title": title,
                "authors": as_str_list(fm.get("authors")),
                "translators": as_str_list(fm.get("translators")),
                "publisher": as_optional_str(fm.get("publisher")) or "",
                "isbn": isbn,
                "cover": as_optional_str(fm.get("cover")) or "",
                "link": as_optional_str(fm.get("link")) or "",
                "pages": pages,
                "bookType": book_type,
                "status": status,
                "startDate": start_date,
                "endDate": end_date,
                "year": year,
                "star": star,
                "notes": notes,
                "description": description,
                "tags": as_str_list(fm.get("tags")),
            }
        )

    def sort_date_int(b: dict) -> int:
        raw = b["endDate"] or b["startDate"] or "0000-00-00"
        digits = re.sub(r"\D", "", raw)
        return int(digits.ljust(8, "0")[:8]) if digits else 0

    books.sort(key=lambda b: (STATUS_ORDER.get(b["status"], 99), -sort_date_int(b), b["title"]))

    author_counts = Counter(a for b in books for a in b["authors"])
    top_authors = [{"name": name, "count": count} for name, count in author_counts.most_common(10)]

    now_kst = datetime.now(tz=KST).strftime("%Y-%m-%d")

    return {
        "meta": {
            "source": "markdown",
            "updatedAt": now_kst,
            "dateRange": {
                "start": min(all_dates) if all_dates else None,
                "end": max(all_dates) if all_dates else None,
            },
            "totalBooks": len(books),
            "countsByStatus": dict(counts_by_status),
            "countsByType": dict(counts_by_type),
            "countsByYear": dict(sorted(counts_by_year.items(), reverse=True)),
            "topAuthors": top_authors,
        },
        "books": books,
    }


def write_books_index(books_dir: Path, payload: dict) -> None:
    """Generate books/README.md so ISBN-named files stay easy to browse on GitHub."""
    books = payload["books"]
    lines: list[str] = [
        "# 도서 목록 인덱스",
        "",
        "> 이 파일은 `python3 scripts/build.py`로 자동 생성됩니다. 파일명은 `YYYY/YYYY-MM-DD-<ISBN>.md` 규칙을 따릅니다.",
        "",
    ]

    def rel_link(b: dict) -> str:
        rel = b["sourcePath"]
        if rel.startswith("books/"):
            rel = rel[len("books/") :]
        return rel

    def append_table(section_title: str, items: list[dict], date_header: str = "날짜") -> None:
        if not items:
            return
        lines.append(f"## {section_title} ({len(items)}권)")
        lines.append("")
        lines.append(f"| 제목 | 저자 | 형태 | {date_header} | 파일 |")
        lines.append("|---|---|:---:|:---:|---|")
        for b in items:
            link = rel_link(b)
            authors = ", ".join(b["authors"]) or "-"
            btype = BOOK_TYPE_LABELS.get(b["bookType"], b["bookType"])
            date_val = b["endDate"] or b["startDate"] or "-"
            star_str = f" (★{b['star']:.1f})" if b["star"] else ""
            lines.append(f"| [{b['title']}]({link}){star_str} | {authors} | {btype} | {date_val} | `{link}` |")
        lines.append("")

    append_table("읽는 중", [b for b in books if b["status"] == "READING"], date_header="시작일")

    done_books = [b for b in books if b["status"] == "DONE"]
    done_years = sorted({b["year"] or "기타" for b in done_books}, reverse=True)
    for yr in done_years:
        yr_books = [b for b in done_books if (b["year"] or "기타") == yr]
        append_table(f"{yr}년 완독", yr_books, date_header="완독일")

    append_table("읽기 전", [b for b in books if b["status"] == "NOT_STARTED"], date_header="등록")
    append_table("중단", [b for b in books if b["status"] == "GIVE_UP"], date_header="중단일")

    (books_dir / "README.md").write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


def render_readme_section(payload: dict) -> str:
    meta = payload["meta"]
    books = payload["books"]
    status_counts = meta["countsByStatus"]
    type_counts = meta["countsByType"]
    year_counts = meta["countsByYear"]

    reading_books = [b for b in books if b["status"] == "READING"]
    recent_done = [b for b in books if b["status"] == "DONE"][:10]

    date_start = meta["dateRange"]["start"] or "-"
    date_end = meta["dateRange"]["end"] or "-"

    lines: list[str] = [
        README_START,
        f"> 마지막 업데이트: `{meta['updatedAt']}` · 기록 기간: `{date_start}` ~ `{date_end}`",
        "",
        "### 독서 현황",
        "",
        f"- **전체 도서**: {meta['totalBooks']}권 "
        f"(완독 {status_counts.get('DONE', 0)} · 읽는 중 {status_counts.get('READING', 0)} · "
        f"읽기 전 {status_counts.get('NOT_STARTED', 0)} · 중단 {status_counts.get('GIVE_UP', 0)})",
        "- **독서 형태**: "
        + " · ".join(
            f"{BOOK_TYPE_LABELS.get(k, k)} {v}권"
            for k, v in sorted(type_counts.items(), key=lambda kv: -kv[1])
        ),
        "- **연도별 완독**: "
        + " · ".join(f"{yr}년 {cnt}권" for yr, cnt in sorted(year_counts.items())),
        "",
    ]

    if reading_books:
        lines.append("### 읽는 중인 책")
        lines.append("")
        for b in reading_books:
            authors = ", ".join(b["authors"]) or "-"
            btype = BOOK_TYPE_LABELS.get(b["bookType"], b["bookType"])
            since = f" ({b['startDate']}~)" if b["startDate"] else ""
            lines.append(f"- **[{b['title']}]({b['sourcePath']})** — {authors} · {btype}{since}")
        lines.append("")

    if recent_done:
        lines.append("### 최근 완독한 책")
        lines.append("")
        lines.append("| 표지 | 제목 | 저자 | 형태 | 완독일 |")
        lines.append("|:---:|---|---|:---:|:---:|")
        for b in recent_done:
            cover_md = f'<img src="{b["cover"]}" width="42" alt="" />' if b["cover"] else ""
            title_md = f"[{b['title']}]({b['sourcePath']})"
            authors = ", ".join(b["authors"]) or "-"
            btype = BOOK_TYPE_LABELS.get(b["bookType"], b["bookType"])
            done_date = b["endDate"] or "-"
            lines.append(f"| {cover_md} | {title_md} | {authors} | {btype} | {done_date} |")
        lines.append("")

    lines.append(README_END)
    return "\n".join(lines)


def update_readme(readme_path: Path, payload: dict) -> None:
    section = render_readme_section(payload)
    if readme_path.exists():
        content = readme_path.read_text(encoding="utf-8")
        if README_START in content and README_END in content:
            pattern = re.compile(
                re.escape(README_START) + r".*?" + re.escape(README_END),
                flags=re.DOTALL,
            )
            readme_path.write_text(pattern.sub(section, content, count=1), encoding="utf-8")
            return

    default_readme = f"""# Book Log

`books/` 하위 연도·상태별 마크다운 파일(`YYYY/YYYY-MM-DD-<ISBN>.md`)로 관리하는 개인 독서 기록 저장소입니다.  
`main` 브랜치에 마크다운 파일을 추가·수정해 푸시하면 GitHub Actions가 자동으로 `data/books.json`을 빌드해 GitHub Pages에 배포합니다.

- **GitHub Pages**: https://barmi.github.io/book-log/
- **도서 전체 인덱스**: [`books/README.md`](books/README.md)
- **운영 및 표지 관리 가이드**: [`GUIDE.md`](GUIDE.md)

{section}

## 새 책 기록 추가하기

```bash
# 1) 서점 URL로 표지·제목·ISBN 자동 추출 후 경로에 맞춰 생성
python3 scripts/add_book.py --url "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=..." --status READING --type eBook

# 2) ISBN으로 생성 (교보문고 표지 자동 연결, ALADIN_TTB_KEY / KAKAO_REST_API_KEY 설정 시 전체 메타데이터 자동 입력)
python3 scripts/add_book.py --isbn 9788954695978 --status DONE --type audioBook

# 3) 제목으로 검색해 추가
python3 scripts/add_book.py --search "프로젝트 헤일메리"
```

## 로컬 빌드 및 파일 정리

```bash
# books/**/*.md -> data/books.json, books/README.md, README.md 갱신
python3 scripts/build.py

# 상태/날짜 변경 후 연도·상태별 폴더로 파일 자동 이동 + 빌드
python3 scripts/build.py --organize

# 로컬 미리보기
python3 -m http.server 8000
```
"""
    readme_path.write_text(default_readme, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build books.json and README files from books/**/*.md.")
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help="Repository root directory",
    )
    parser.add_argument(
        "--organize",
        action="store_true",
        help="Move Markdown files into canonical year/status folders using YYYY-MM-DD-ISBN.md",
    )
    parser.add_argument("--no-readme", action="store_true", help="Skip updating README.md and books/README.md")
    args = parser.parse_args()

    if args.organize:
        moved = organize_markdown_files(args.repo_root)
        print(f"Organized {moved} Markdown file(s)")

    payload = build_from_markdown(args.repo_root)

    data_dir = args.repo_root / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    out_json = data_dir / "books.json"
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if not args.no_readme:
        write_books_index(args.repo_root / "books", payload)
        update_readme(args.repo_root / "README.md", payload)

    print(
        f"Built {payload['meta']['totalBooks']} books -> {out_json}"
        + ("" if args.no_readme else f", {args.repo_root / 'books' / 'README.md'}, and {args.repo_root / 'README.md'}")
    )


if __name__ == "__main__":
    main()
