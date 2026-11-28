#!/usr/bin/env python3
"""Create a new book Markdown file in books/ with cover & metadata auto-fetch.

Supports:
  1. --url <aladin/yes24/kyobo/naver URL>  (zero API keys; extracts Open Graph + ISBN)
  2. --isbn <ISBN-13>                      (uses ALADIN_TTB_KEY / KAKAO_REST_API_KEY if set,
                                            else keyless Aladin web lookup -> Google Books -> Kyobo cover)
  3. --search "<query>"                    (uses ALADIN_TTB_KEY / KAKAO_REST_API_KEY / Google Books)
  4. --title "<title>"                     (manual quick creation)
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from build import canonical_relative_path

KST = timezone(timedelta(hours=9))
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 book-log/1.0"


def today_kst() -> str:
    return datetime.now(tz=KST).strftime("%Y-%m-%d")


def yaml_quote(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def http_get(url: str, headers: dict[str, str] | None = None, timeout: int = 12) -> tuple[bytes, str]:
    req_headers = {"User-Agent": USER_AGENT}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        charset = resp.headers.get_content_charset() or "utf-8"
        return resp.read(), charset


def url_exists(url: str) -> bool:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="HEAD")
        with urllib.request.urlopen(req, timeout=8) as resp:
            return 200 <= resp.status < 300
    except Exception:
        return False


def kyobo_cover_url(isbn: str) -> str:
    digits = re.sub(r"\D", "", isbn)
    if len(digits) == 13:
        return f"https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/{digits}.jpg"
    return ""


def parse_aladin_product_page(page: str, url: str) -> dict:
    def meta_content(prop: str) -> str:
        patterns = [
            rf'<meta[^>]+(?:property|name)=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']*)["\']',
            rf'<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']{re.escape(prop)}["\']',
        ]
        for pat in patterns:
            m = re.search(pat, page, flags=re.IGNORECASE)
            if m:
                return html.unescape(m.group(1)).strip()
        return ""

    raw_title = meta_content("og:title") or meta_content("twitter:title")
    title = raw_title.split("|")[0].strip() if "|" in raw_title else raw_title
    title = re.sub(r"\s*[-:]\s*(알라딘|예스24|YES24|교보문고|네이버).*$", "", title).strip()

    cover = meta_content("og:image") or meta_content("twitter:image")
    description = re.sub(r"\s+", " ", meta_content("og:description") or meta_content("description")).strip()
    isbn_meta = meta_content("books:isbn") or meta_content("product:isbn")
    if not isbn_meta:
        isbn_match = re.search(r"\b(97[89]\d{10})\b", page)
        if isbn_match:
            isbn_meta = isbn_match.group(1)

    authors: list[str] = []
    translators: list[str] = []
    publisher = ""

    # Aladin author/publisher links have class="Ere_sub2_title"
    sub_links = re.findall(r'<a[^>]+class="[^"]*Ere_sub2_title[^"]*"[^>]*>([^<]+)</a>', page)
    if sub_links:
        for idx, text in enumerate(sub_links):
            val = html.unescape(text).strip()
            if not val:
                continue
            # Last Ere_sub2_title in the author/publisher row is typically publisher
            if idx == len(sub_links) - 1 and len(sub_links) >= 2:
                publisher = val
            else:
                authors.append(val)

    # Check if any translator is labeled in the surrounding text
    trans_match = re.findall(r'>([^<]+)</a>\s*\(옮긴이\)', page)
    if trans_match:
        translators = [html.unescape(t).strip() for t in trans_match if t.strip()]
        authors = [a for a in authors if a not in translators]

    page_match = re.search(r"(\d{2,4})\s*쪽", page)
    pages = int(page_match.group(1)) if page_match else None

    if not cover and isbn_meta:
        candidate = kyobo_cover_url(isbn_meta)
        if candidate and url_exists(candidate):
            cover = candidate

    return {
        "title": title,
        "authors": authors,
        "translators": translators,
        "publisher": publisher,
        "isbn": isbn_meta,
        "cover": cover,
        "link": url,
        "pages": pages,
        "description": description,
        "tags": [],
    }


def fetch_aladin_web_by_isbn(isbn: str) -> dict | None:
    try:
        q = urllib.parse.urlencode({"SearchTarget": "Book", "SearchWord": isbn})
        search_url = f"https://www.aladin.co.kr/search/wsearchresult.aspx?{q}"
        raw_bytes, charset = http_get(search_url)
        body = raw_bytes.decode(charset, errors="replace")
        m = re.search(r'class="ss_book_box"[^>]+itemId="(\d+)"', body, flags=re.IGNORECASE)
        if not m:
            return None
        product_url = f"https://www.aladin.co.kr/shop/wproduct.aspx?ItemId={m.group(1)}"
        p_bytes, p_charset = http_get(product_url)
        page = p_bytes.decode(p_charset, errors="replace")
        result = parse_aladin_product_page(page, product_url)
        if not result.get("isbn"):
            result["isbn"] = isbn
        return result if result.get("title") else None
    except Exception:
        return None


def fetch_from_url(url: str) -> dict:
    raw_bytes, charset = http_get(url)
    try:
        page = raw_bytes.decode(charset, errors="replace")
    except LookupError:
        page = raw_bytes.decode("utf-8", errors="replace")

    if "aladin.co.kr" in url:
        return parse_aladin_product_page(page, url)

    def meta_content(prop: str) -> str:
        patterns = [
            rf'<meta[^>]+(?:property|name)=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']*)["\']',
            rf'<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']{re.escape(prop)}["\']',
        ]
        for pat in patterns:
            m = re.search(pat, page, flags=re.IGNORECASE)
            if m:
                return html.unescape(m.group(1)).strip()
        return ""

    title = meta_content("og:title") or meta_content("twitter:title")
    title = re.sub(r"\s*[-|:]\s*(알라딘|예스24|YES24|교보문고|네이버).*$", "", title).strip()
    cover = meta_content("og:image") or meta_content("twitter:image")
    description = re.sub(r"\s+", " ", meta_content("og:description") or meta_content("description")).strip()
    author_meta = meta_content("books:author") or meta_content("author")
    isbn_meta = meta_content("books:isbn") or meta_content("product:isbn")

    if not isbn_meta:
        isbn_match = re.search(r"\b(97[89]\d{10})\b", page)
        if isbn_match:
            isbn_meta = isbn_match.group(1)

    authors = [a.strip() for a in re.split(r"[,/]", author_meta) if a.strip()] if author_meta else []
    if not cover and isbn_meta:
        candidate = kyobo_cover_url(isbn_meta)
        if candidate and url_exists(candidate):
            cover = candidate

    return {
        "title": title,
        "authors": authors,
        "translators": [],
        "publisher": "",
        "isbn": isbn_meta,
        "cover": cover,
        "link": url,
        "pages": None,
        "description": description,
        "tags": [],
    }


def fetch_aladin_isbn(isbn: str, ttb_key: str) -> dict | None:
    params = urllib.parse.urlencode(
        {
            "ttbkey": ttb_key,
            "itemIdType": "ISBN13" if len(isbn) == 13 else "ISBN",
            "ItemId": isbn,
            "output": "js",
            "Version": "20131101",
            "Cover": "Big",
            "OptResult": "packing,ratingInfo",
        }
    )
    raw_bytes, _ = http_get(f"https://www.aladin.co.kr/ttb/api/ItemLookUp.aspx?{params}")
    data = json.loads(raw_bytes.decode("utf-8", errors="replace"))
    items = data.get("item") or []
    if not items:
        return None
    return normalize_aladin_item(items[0])


def search_aladin(query: str, ttb_key: str) -> list[dict]:
    params = urllib.parse.urlencode(
        {
            "ttbkey": ttb_key,
            "Query": query,
            "QueryType": "Keyword",
            "MaxResults": 5,
            "SearchTarget": "Book",
            "output": "js",
            "Version": "20131101",
            "Cover": "Big",
        }
    )
    raw_bytes, _ = http_get(f"https://www.aladin.co.kr/ttb/api/ItemSearch.aspx?{params}")
    data = json.loads(raw_bytes.decode("utf-8", errors="replace"))
    return [normalize_aladin_item(it) for it in (data.get("item") or [])]


def normalize_aladin_item(item: dict) -> dict:
    raw_author = item.get("author") or ""
    authors: list[str] = []
    translators: list[str] = []
    for part in raw_author.split(","):
        part = part.strip()
        if not part:
            continue
        if "(옮긴이)" in part or "(역)" in part:
            translators.append(re.sub(r"\s*\(.*?\)", "", part).strip())
        else:
            authors.append(re.sub(r"\s*\(.*?\)", "", part).strip())
    cat_name = item.get("categoryName") or ""
    tags = [c.strip() for c in cat_name.split(">") if c.strip() and c.strip() != "국내도서"][:4]
    pages = (item.get("subInfo") or {}).get("itemPage")
    return {
        "title": html.unescape(item.get("title") or "").strip(),
        "authors": authors,
        "translators": translators,
        "publisher": (item.get("publisher") or "").strip(),
        "isbn": (item.get("isbn13") or item.get("isbn") or "").strip(),
        "cover": (item.get("cover") or "").strip(),
        "link": (item.get("link") or "").strip(),
        "pages": int(pages) if pages else None,
        "description": html.unescape(item.get("description") or "").strip(),
        "tags": tags,
    }


def search_kakao(query: str, api_key: str, target: str | None = None) -> list[dict]:
    params_dict: dict[str, str | int] = {"query": query, "size": 5}
    if target:
        params_dict["target"] = target
    params = urllib.parse.urlencode(params_dict)
    raw_bytes, _ = http_get(
        f"https://dapi.kakao.com/v3/search/book?{params}",
        headers={"Authorization": f"KakaoAK {api_key}"},
    )
    data = json.loads(raw_bytes.decode("utf-8", errors="replace"))
    results: list[dict] = []
    for doc in data.get("documents") or []:
        isbns = (doc.get("isbn") or "").split()
        isbn13 = next((x for x in isbns if len(x) == 13), isbns[0] if isbns else "")
        cover = (doc.get("thumbnail") or "").strip()
        if not cover and isbn13:
            cover = kyobo_cover_url(isbn13)
        results.append(
            {
                "title": (doc.get("title") or "").strip(),
                "authors": [a.strip() for a in (doc.get("authors") or []) if a.strip()],
                "translators": [t.strip() for t in (doc.get("translators") or []) if t.strip()],
                "publisher": (doc.get("publisher") or "").strip(),
                "isbn": isbn13,
                "cover": cover,
                "link": (doc.get("url") or "").strip(),
                "pages": None,
                "description": (doc.get("contents") or "").strip(),
                "tags": [],
            }
        )
    return results


def search_google_books(query: str) -> list[dict]:
    try:
        params = urllib.parse.urlencode({"q": query, "maxResults": 5})
        raw_bytes, _ = http_get(f"https://www.googleapis.com/books/v1/volumes?{params}")
        data = json.loads(raw_bytes.decode("utf-8", errors="replace"))
    except Exception:
        return []
    results: list[dict] = []
    for item in data.get("items") or []:
        info = item.get("volumeInfo") or {}
        ids = info.get("industryIdentifiers") or []
        isbn13 = next((x.get("identifier") for x in ids if x.get("type") == "ISBN_13"), "")
        if not isbn13 and ids:
            isbn13 = ids[0].get("identifier") or ""
        img_links = info.get("imageLinks") or {}
        cover = (img_links.get("thumbnail") or img_links.get("smallThumbnail") or "").replace("http://", "https://")
        if isbn13:
            kyobo = kyobo_cover_url(isbn13)
            if kyobo and url_exists(kyobo):
                cover = kyobo
        results.append(
            {
                "title": (info.get("title") or "").strip(),
                "authors": [a.strip() for a in (info.get("authors") or []) if a.strip()],
                "translators": [],
                "publisher": (info.get("publisher") or "").strip(),
                "isbn": isbn13,
                "cover": cover,
                "link": (info.get("infoLink") or "").strip(),
                "pages": info.get("pageCount"),
                "description": re.sub(r"\s+", " ", info.get("description") or "").strip(),
                "tags": [c.strip() for c in (info.get("categories") or []) if c.strip()],
            }
        )
    return results


def render_markdown(book: dict) -> str:
    lines: list[str] = ["---"]
    lines.append(f"title: {yaml_quote(book['title'])}")

    if book["authors"]:
        lines.append("authors:")
        for a in book["authors"]:
            lines.append(f"  - {yaml_quote(a)}")
    else:
        lines.append("authors: []")

    if book.get("translators"):
        lines.append("translators:")
        for t in book["translators"]:
            lines.append(f"  - {yaml_quote(t)}")

    if book.get("publisher"):
        lines.append(f"publisher: {yaml_quote(book['publisher'])}")
    if book.get("isbn"):
        lines.append(f"isbn: {yaml_quote(book['isbn'])}")
    if book.get("cover"):
        lines.append(f"cover: {yaml_quote(book['cover'])}")
    if book.get("link"):
        lines.append(f"link: {yaml_quote(book['link'])}")
    if book.get("pages"):
        lines.append(f"pages: {int(book['pages'])}")

    lines.append(f"bookType: {yaml_quote(book['bookType'])}")
    lines.append(f"status: {yaml_quote(book['status'])}")

    if book.get("startDate"):
        lines.append(f"startDate: {yaml_quote(book['startDate'])}")
    if book.get("endDate"):
        lines.append(f"endDate: {yaml_quote(book['endDate'])}")
    if book.get("star") is not None:
        lines.append(f"star: {book['star']}")

    if book.get("tags"):
        lines.append("tags:")
        for tag in book["tags"]:
            lines.append(f"  - {yaml_quote(tag)}")

    lines.append("---")
    lines.append("")
    lines.append("## 메모")
    lines.append("")
    if book.get("notes"):
        lines.append(book["notes"].strip())
        lines.append("")

    if book.get("description"):
        lines.append("## 책 소개")
        lines.append("")
        lines.append(book["description"])
        lines.append("")

    return "\n".join(lines)


def pick_candidate(candidates: list[dict], auto_yes: bool) -> dict:
    if len(candidates) == 1 or auto_yes or not sys.stdin.isatty():
        return candidates[0]
    print("검색 결과:")
    for idx, c in enumerate(candidates, 1):
        authors = ", ".join(c["authors"]) or "-"
        pub = c["publisher"] or "-"
        print(f"  [{idx}] {c['title']} — {authors} ({pub}) ISBN:{c['isbn'] or '-'}")
    choice = input("번호 선택 (기본 1): ").strip()
    if choice.isdigit() and 1 <= int(choice) <= len(candidates):
        return candidates[int(choice) - 1]
    return candidates[0]


def resolve_book_metadata(
    *,
    url: str = "",
    isbn: str = "",
    search: str = "",
    title: str = "",
    auto_yes: bool = False,
) -> dict:
    aladin_key = os.environ.get("ALADIN_TTB_KEY", "").strip()
    kakao_key = os.environ.get("KAKAO_REST_API_KEY", "").strip()
    book: dict | None = None

    if url:
        book = fetch_from_url(url)
        if book.get("isbn") and aladin_key:
            enriched = fetch_aladin_isbn(book["isbn"], aladin_key)
            if enriched:
                book = {**book, **{k: v for k, v in enriched.items() if v}}
    elif isbn:
        clean_isbn = re.sub(r"\D", "", isbn)
        if aladin_key:
            book = fetch_aladin_isbn(clean_isbn, aladin_key)
        elif kakao_key:
            hits = search_kakao(clean_isbn, kakao_key, target="isbn")
            book = hits[0] if hits else None
        if not book:
            book = fetch_aladin_web_by_isbn(clean_isbn)
        if not book:
            hits = search_google_books(f"isbn:{clean_isbn}")
            book = hits[0] if hits else None
        if not book:
            book = {
                "title": title or f"ISBN-{clean_isbn}",
                "authors": [],
                "translators": [],
                "publisher": "",
                "isbn": clean_isbn,
                "cover": kyobo_cover_url(clean_isbn),
                "link": "",
                "pages": None,
                "description": "",
                "tags": [],
            }
    elif search:
        candidates: list[dict] = []
        if aladin_key:
            candidates = search_aladin(search, aladin_key)
        elif kakao_key:
            candidates = search_kakao(search, kakao_key)
        else:
            candidates = search_google_books(search)
        if not candidates:
            raise SystemExit(f"검색 결과가 없습니다: {search}")
        book = pick_candidate(candidates, auto_yes=auto_yes)
    else:
        book = {
            "title": title.strip(),
            "authors": [],
            "translators": [],
            "publisher": "",
            "isbn": "",
            "cover": "",
            "link": "",
            "pages": None,
            "description": "",
            "tags": [],
        }

    return book


def main() -> None:
    parser = argparse.ArgumentParser(description="Add a new book Markdown file to books/.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--url", help="Bookstore product URL (Aladin / Yes24 / Kyobo)")
    group.add_argument("--isbn", help="ISBN-13 (or ISBN-10)")
    group.add_argument("--search", help="Book title/keyword to search")
    group.add_argument("--title", help="Manual book title (no network call)")

    parser.add_argument("--author", action="append", default=[], help="Author name (repeatable)")
    parser.add_argument("--publisher", default="", help="Publisher name")
    parser.add_argument("--cover", default="", help="Cover image URL")
    parser.add_argument("--link", default="", help="Bookstore URL override")
    parser.add_argument("--tag", action="append", default=[], help="Tag (repeatable)")
    parser.add_argument("--notes", default="", help="Initial reading notes (Markdown)")
    parser.add_argument(
        "--status",
        choices=["DONE", "READING", "NOT_STARTED", "GIVE_UP"],
        default="READING",
        help="Reading status (default: READING)",
    )
    parser.add_argument(
        "--type",
        dest="book_type",
        choices=["audioBook", "eBook", "paperBook"],
        default="eBook",
        help="Book format (default: eBook)",
    )
    parser.add_argument("--start", default="", help="Start date YYYY-MM-DD")
    parser.add_argument("--end", default="", help="End date YYYY-MM-DD")
    parser.add_argument("--star", type=float, default=None, help="Rating (e.g. 4.5)")
    parser.add_argument("--yes", action="store_true", help="Automatically select first search result")
    parser.add_argument("--no-build", action="store_true", help="Skip running scripts/build.py")
    args = parser.parse_args()

    book = resolve_book_metadata(
        url=args.url or "",
        isbn=args.isbn or "",
        search=args.search or "",
        title=args.title or "",
        auto_yes=args.yes,
    )

    if args.author:
        book["authors"] = args.author
    if args.publisher:
        book["publisher"] = args.publisher
    if args.cover:
        book["cover"] = args.cover
    if args.link:
        book["link"] = args.link
    if args.tag:
        book["tags"] = args.tag
    if args.notes:
        book["notes"] = args.notes
    book["status"] = args.status
    book["bookType"] = args.book_type
    book["startDate"] = args.start or (today_kst() if args.status in ("READING", "DONE") else "")
    book["endDate"] = args.end or (today_kst() if args.status == "DONE" else "")
    book["star"] = args.star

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
    print(f"Created: {target.relative_to(repo_root)}")

    if not args.no_build:
        subprocess.run([sys.executable, str(repo_root / "scripts" / "build.py")], check=True)


if __name__ == "__main__":
    main()
