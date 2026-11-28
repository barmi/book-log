#!/usr/bin/env python3
"""One-time migration script: export Bookmory SQLite backup (.db) to books/*.md."""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

from build import canonical_relative_path

KST = timezone(timedelta(hours=9))


def ts_to_date(ms: int | float | None) -> str | None:
    if not ms:
        return None
    try:
        value = float(ms)
        if value > 1e14:
            value /= 1000.0
        return datetime.fromtimestamp(value / 1000.0, tz=KST).strftime("%Y-%m-%d")
    except (ValueError, OSError, OverflowError):
        return None


def clean_text(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def parse_tags(raw_tags: str | list | None) -> list[str]:
    if not raw_tags:
        return []
    items = [str(t).strip() for t in raw_tags] if isinstance(raw_tags, list) else re.split(r"\s+", str(raw_tags).strip())
    result: list[str] = []
    seen: set[str] = set()
    for item in items:
        clean = item.lstrip("#").strip()
        if clean and clean not in seen:
            seen.add(clean)
            result.append(clean)
    return result


def slugify_title(title: str) -> str:
    cleaned = re.sub(r"\[.*?\]", "", title).strip()
    slug = re.sub(r"[^\w가-힣]+", "-", cleaned).strip("-")
    return slug or "untitled"


def yaml_quote(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def render_book_markdown(book: dict) -> str:
    lines: list[str] = ["---"]
    lines.append(f"title: {yaml_quote(book['title'])}")

    if book["authors"]:
        lines.append("authors:")
        for author in book["authors"]:
            lines.append(f"  - {yaml_quote(author)}")
    else:
        lines.append("authors: []")

    if book["translators"]:
        lines.append("translators:")
        for translator in book["translators"]:
            lines.append(f"  - {yaml_quote(translator)}")

    if book["publisher"]:
        lines.append(f"publisher: {yaml_quote(book['publisher'])}")
    if book["isbn"]:
        lines.append(f"isbn: {yaml_quote(book['isbn'])}")
    if book["cover"]:
        lines.append(f"cover: {yaml_quote(book['cover'])}")
    if book["link"]:
        lines.append(f"link: {yaml_quote(book['link'])}")
    if book["pages"]:
        lines.append(f"pages: {book['pages']}")

    lines.append(f"bookType: {yaml_quote(book['bookType'])}")
    lines.append(f"status: {yaml_quote(book['status'])}")

    if book["startDate"]:
        lines.append(f"startDate: {yaml_quote(book['startDate'])}")
    if book["endDate"]:
        lines.append(f"endDate: {yaml_quote(book['endDate'])}")
    if book["star"] is not None:
        lines.append(f"star: {book['star']}")

    if book["tags"]:
        lines.append("tags:")
        for tag in book["tags"]:
            lines.append(f"  - {yaml_quote(tag)}")

    lines.append("---")
    lines.append("")

    body_sections: list[str] = []
    if book["comment"]:
        body_sections.append(f"## 메모\n\n{book['comment']}")
    if book["description"]:
        body_sections.append(f"## 책 소개\n\n{book['description']}")

    if body_sections:
        lines.append("\n\n".join(body_sections))
        lines.append("")

    return "\n".join(lines)


def migrate_db(db_path: Path, books_dir: Path, overwrite: bool = False) -> tuple[int, int]:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    books_dir.mkdir(parents=True, exist_ok=True)
    used_slugs: set[str] = set()
    written = 0
    skipped = 0

    for row in cur.execute(
        "SELECT key, value FROM entry WHERE store = 'books' AND (deleted IS NULL OR deleted = 0)"
    ):
        raw = json.loads(row["value"])

        translators = [t.strip() for t in (raw.get("translators") or []) if str(t).strip()]
        raw_authors = [a.strip() for a in (raw.get("authors") or []) if str(a).strip()]
        if not raw_authors and raw.get("author"):
            raw_authors = [str(raw["author"]).strip()]
        authors = [a for a in raw_authors if a not in translators] or raw_authors

        status_list = raw.get("status_list") or []
        status = status_list[0] if status_list else "NOT_STARTED"

        raw_reads = [rd for rd in (raw.get("reads") or []) if isinstance(rd, dict)]
        latest = raw_reads[-1] if raw_reads else {}
        start_date = ts_to_date(latest.get("start"))
        end_date = ts_to_date(latest.get("end"))
        book_type = latest.get("book_type") or raw.get("book_type") or "paperBook"
        star_val = latest.get("star")
        star = float(star_val) if star_val and float(star_val) > 0 else None
        comment = clean_text(latest.get("comment"))

        real_pages = raw.get("real_total_page")
        pages = int(real_pages) if real_pages and float(real_pages) > 0 else None

        book = {
            "title": clean_text(raw.get("title")),
            "authors": authors,
            "translators": translators,
            "publisher": clean_text(raw.get("publisher")),
            "isbn": clean_text(raw.get("isbn")),
            "cover": clean_text(raw.get("image")),
            "link": clean_text(raw.get("link")),
            "description": clean_text(raw.get("description")),
            "pages": pages,
            "bookType": book_type,
            "status": status,
            "startDate": start_date,
            "endDate": end_date,
            "star": star,
            "comment": comment,
            "tags": parse_tags(raw.get("tags")),
        }

        rel_target = canonical_relative_path(
            book["status"],
            book["startDate"],
            book["endDate"],
            book["isbn"],
            book["title"],
        )
        rel_key = rel_target.as_posix()
        target = books_dir / rel_target
        suffix = 2
        while rel_key in used_slugs:
            candidate = rel_target.with_name(f"{rel_target.stem}-{suffix}.md")
            rel_key = candidate.as_posix()
            target = books_dir / candidate
            suffix += 1
        used_slugs.add(rel_key)

        if target.exists() and not overwrite:
            skipped += 1
            continue

        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(render_book_markdown(book), encoding="utf-8")
        written += 1

    conn.close()
    return written, skipped


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate Bookmory SQLite backup into books/*.md files.")
    parser.add_argument("db_path", type=Path, help="Path to Bookmory .db backup file")
    parser.add_argument(
        "--books-dir",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "books",
        help="Target directory for Markdown files (default: <repo>/books)",
    )
    parser.add_argument("--overwrite", action="store_true", help="Overwrite existing Markdown files")
    args = parser.parse_args()

    if not args.db_path.exists():
        raise SystemExit(f"Error: DB file not found: {args.db_path}")

    written, skipped = migrate_db(args.db_path, args.books_dir, overwrite=args.overwrite)
    print(f"Migrated {written} Markdown files to {args.books_dir} (skipped {skipped})")


if __name__ == "__main__":
    main()
