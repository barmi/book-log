#!/usr/bin/env python3
"""Parse a GitHub Issue Form body (`add-book`) and register the book into books/."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

from add_book import render_markdown, resolve_book_metadata, today_kst
from build import canonical_relative_path

NO_RESPONSE = {"_No response_", "None", "none", "N/A", "-"}


def parse_issue_form(body: str) -> dict[str, str]:
    """Parse GitHub Issue Form sections (`### Heading\\n\\nValue`)."""
    sections: dict[str, str] = {}
    current_key: str | None = None
    buf: list[str] = []

    for line in body.replace("\r\n", "\n").splitlines():
        heading = re.match(r"^###\s+(.+?)\s*$", line)
        if heading:
            if current_key is not None:
                val = "\n".join(buf).strip()
                sections[current_key] = "" if val in NO_RESPONSE else val
            current_key = heading.group(1)
            buf = []
        elif current_key is not None:
            buf.append(line)

    if current_key is not None:
        val = "\n".join(buf).strip()
        sections[current_key] = "" if val in NO_RESPONSE else val

    return sections


def pick_field(sections: dict[str, str], *keywords: str) -> str:
    for heading, value in sections.items():
        lowered = heading.lower()
        if any(kw.lower() in lowered for kw in keywords):
            return value.strip()
    return ""


def main() -> None:
    issue_body = os.environ.get("ISSUE_BODY", "")
    issue_title = os.environ.get("ISSUE_TITLE", "")
    if not issue_body.strip():
        raise SystemExit("ISSUE_BODY is empty")

    sections = parse_issue_form(issue_body)

    isbn = re.sub(r"\D", "", pick_field(sections, "isbn"))
    url = pick_field(sections, "url", "서점 링크")
    title_override = pick_field(sections, "제목", "title")
    author_override = pick_field(sections, "저자", "author")
    publisher_override = pick_field(sections, "출판사", "publisher")
    cover_override = pick_field(sections, "표지", "cover")
    status = pick_field(sections, "독서 상태", "status").upper() or "READING"
    book_type = pick_field(sections, "도서 형태", "booktype", "type") or "eBook"
    start_date = pick_field(sections, "시작일", "startdate")
    end_date = pick_field(sections, "완독일", "종료일", "enddate")
    star_raw = pick_field(sections, "평점", "star")
    tags_raw = pick_field(sections, "태그", "tags")
    notes = pick_field(sections, "메모", "notes")

    # Fallback: allow bare ISBN anywhere in issue title or body
    if not isbn and not url:
        m = re.search(r"\b(97[89]\d{10})\b", f"{issue_title}\n{issue_body}")
        if m:
            isbn = m.group(1)

    if status not in ("DONE", "READING", "NOT_STARTED", "GIVE_UP"):
        status = "READING"
    if book_type not in ("audioBook", "eBook", "paperBook"):
        book_type = "eBook"

    if not isbn and not url and not title_override:
        raise SystemExit("ISBN, 서점 URL, 또는 책 제목 중 최소 하나는 입력해야 합니다.")

    book = resolve_book_metadata(
        url=url,
        isbn=isbn,
        title=title_override,
        auto_yes=True,
    )

    if title_override and (not book.get("title") or book["title"].startswith("ISBN-")):
        book["title"] = title_override
    if author_override and not book.get("authors"):
        book["authors"] = [a.strip() for a in re.split(r"[,/]", author_override) if a.strip()]
    if publisher_override and not book.get("publisher"):
        book["publisher"] = publisher_override
    if cover_override:
        book["cover"] = cover_override
    if tags_raw:
        book["tags"] = [t.lstrip("#").strip() for t in re.split(r"[,\s]+", tags_raw) if t.strip()]
    if notes:
        book["notes"] = notes

    book["status"] = status
    book["bookType"] = book_type
    book["startDate"] = start_date or (today_kst() if status in ("READING", "DONE") else "")
    book["endDate"] = end_date or (today_kst() if status == "DONE" else "")
    try:
        star_val = float(star_raw) if star_raw else None
        book["star"] = star_val if star_val and star_val > 0 else None
    except ValueError:
        book["star"] = None

    repo_root = Path(__file__).resolve().parent.parent
    books_dir = repo_root / "books"

    rel_target = canonical_relative_path(
        book["status"],
        book["startDate"] or None,
        book["endDate"] or None,
        book.get("isbn") or None,
        book["title"],
    )
    target = books_dir / rel_target
    suffix = 2
    while target.exists():
        target = target.with_name(f"{rel_target.stem}-{suffix}.md")
        suffix += 1

    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(render_markdown(book), encoding="utf-8")

    subprocess.run([sys.executable, str(repo_root / "scripts" / "build.py"), "--organize"], check=True)

    rel_path = target.relative_to(repo_root).as_posix()
    print(f"REGISTERED_PATH={rel_path}")
    print(f"REGISTERED_TITLE={book['title']}")

    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        with open(github_output, "a", encoding="utf-8") as fh:
            fh.write(f"file_path={rel_path}\n")
            fh.write(f"book_title={book['title']}\n")


if __name__ == "__main__":
    main()
