# Book Log 관리 가이드

북모리 없이 `books/*.md` 마크다운 파일만으로 독서 기록을 꾸준히 관리하고, GitHub Pages에 자동 배포하기 위한 운영 가이드입니다.

---

## 1. 기본 구조와 동작 방식

- **웹 메뉴 구성** (`https://barmi.github.io/book-log/`):
  - **서재 (`#shelf`)**: 전체 도서 표지 그리드, 상태·연도·형태 필터, 검색·정렬, 상세 모달
  - **독서 달력 (`#calendar`)**: 월간 표지 캘린더, 연간 월별 완독 현황 바, 완독일/시작일 전환
  - **책 찾기 · 등록 (`#discover`)**: ISBN 표지 즉시 미리보기, 제목·저자 검색 및 표지·정보 비교, GitHub 이슈 자동 등록 & 새 MD 파일 원클릭 생성
- **원본 데이터(Single Source of Truth)**: `books/` 하위 연도·상태별 마크다운 파일 (책 1권 = 1파일, 100% ASCII 파일명)
  ```text
  books/
  ├── README.md                              # 자동 생성되는 전체 도서 인덱스 (제목·저자·링크)
  ├── _template.md                           # 새 책 작성용 템플릿 (빌드 제외)
  ├── 2026/2026-11-28-9791139721973.md       # 연도별 완독 도서 (YYYY/YYYY-MM-DD-ISBN.md)
  ├── 2025/...
  ├── 2024/...
  ├── reading/2026-08-01-9788925588711.md    # 읽는 중인 책
  ├── backlog/9791190776752.md               # 읽기 전 책
  └── dropped/2026-01-19-9791191114768.md    # 중단한 책
  ```
- **자동 생성 파일**: `data/books.json`, `books/README.md`, `README.md` 통계 영역
- **자동 배포 & 이슈 자동 등록 (IssueOps)**:
  - `main` 브랜치에 푸시하면 `.github/workflows/pages.yml`이 자동으로 `data/books.json`을 빌드해 GitHub Pages에 배포합니다.
  - 저장소 소유자(`barmi`)가 `add-book` 라벨 이슈([새 책 등록 폼](https://github.com/barmi/book-log/issues/new?template=add-book.yml))에 ISBN-13을 등록하면 `.github/workflows/issue-add-book.yml`이 자동으로 표지·도서 정보를 조회해 `books/`에 마크다운을 커밋하고, 이슈를 닫은 뒤 GitHub Pages까지 자동 배포합니다.

---

## 2. 도서 표지 가져오는 방법

### ① API 키 없이 가장 빠른 방법: 서점 URL 자동 추출
알라딘·예스24·교보문고 상품 페이지 URL만 넘기면 Open Graph(`og:image`, `og:title`, `og:description`)와 ISBN을 자동 추출해 `books/<제목>.md`를 만들어 줍니다.

```bash
python3 scripts/add_book.py --url "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=..." --status READING --type eBook
```

### ② API 키 없이 ISBN만으로 표지 연결 (교보문고 URL 규칙)
국내 출간 도서는 대부분 ISBN-13만으로 교보문고 CDN 표지가 바로 열립니다.

```text
https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/<ISBN13>.jpg
```

CLI로 실행하면 Google Books 메타데이터 조회 + 교보문고 표지 존재 여부를 자동 확인해 파일까지 생성합니다.

```bash
python3 scripts/add_book.py --isbn 9788954695978 --status DONE --type audioBook
```

### ③ 가장 정확한 국내 도서 검색: 무료 Open API 키 연동 (선택)
책 제목만으로 검색해 저자·역자·출판사·쪽수·카테고리 태그·고화질 표지까지 한 번에 채우고 싶다면 아래 중 하나를 환경변수에 등록해 두세요.

- **알라딘 Open API (추천)**: `ALADIN_TTB_KEY` 발급 후 `~/.zshrc`에 추가
  ```bash
  export ALADIN_TTB_KEY="ttb..."
  python3 scripts/add_book.py --search "프로젝트 헤일메리" --status READING --type audioBook
  ```
- **카카오 책 검색 API**: `KAKAO_REST_API_KEY` 발급 후 `~/.zshrc`에 추가
  ```bash
  export KAKAO_REST_API_KEY="..."
  python3 scripts/add_book.py --search "프로젝트 헤일메리"
  ```

### ④ 외부 이미지 링크 깨짐이 걱정될 때 (선택)
현재는 저작권과 저장소 용량을 고려해 서점 CDN URL을 그대로 참조하며, 이미지 로드 실패 시 기본 플레이스홀더로 안전하게 대체됩니다.  
특정 도서의 표지가 깨지거나 절판 도서라면 이미지를 `assets/covers/<파일명>.jpg`에 저장하고 frontmatter에 `cover: "assets/covers/<파일명>.jpg"`처럼 상대 경로로 넣으면 됩니다.

---

## 3. 마크다운 작성 규칙 (Frontmatter & 본문)

새 파일을 직접 만들 때는 [`books/_template.md`](books/_template.md)를 복사해서 사용하세요. (`_`로 시작하는 파일은 빌드에서 자동 제외됩니다.)

```yaml
---
title: "책 제목"
authors:
  - "저자명"
translators:        # 선택: 번역서일 때만 작성
  - "역자명"
publisher: "출판사"
isbn: "9780000000000"
cover: "https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/9780000000000.jpg"
link: "https://..."
pages: 320          # 선택
bookType: "audioBook"  # audioBook | eBook | paperBook
status: "READING"      # NOT_STARTED | READING | DONE | GIVE_UP
startDate: "2026-11-28"
endDate: ""            # 완독 또는 중단 시 YYYY-MM-DD 입력
star: 4.5              # 선택 (0.5 단위 추천)
tags:
  - "소설"
  - "SF"
---

## 메모

- 인상 깊었던 문장이나 생각을 마크다운으로 자유롭게 작성합니다.
- **굵게**, *기울임*, `코드`, > 인용구, 목록, [링크](https://...)가 웹 상세 모달에 그대로 렌더링됩니다.

## 책 소개

(선택) 출판사 소개글을 남겨두면 상세 모달에서 접기/펼치기로 표시됩니다.
```

---

## 4. 오래 잘 관리하기 위한 운영 팁

1. **폴더·파일명 규칙 & 자동 정리**:
   - 완독은 `books/<YYYY>/<YYYY-MM-DD>-<ISBN>.md`, 읽는 중은 `books/reading/`, 읽기 전은 `books/backlog/`, 중단은 `books/dropped/`에 둡니다.
   - 한글 인코딩 깨짐이 없고 Git 로그와 URL이 깔끔하며, 제목으로 찾고 싶을 때는 자동 생성되는 [`books/README.md`](books/README.md) 인덱스를 보면 됩니다.
   - 읽는 중(`reading/`) 책을 완독(`DONE`)으로 바꾼 뒤 `python3 scripts/build.py --organize`를 실행하면 파일이 `books/<연도>/`로 자동 이동하고 인덱스도 함께 갱신됩니다.
2. **상태 업데이트 루틴**:
   - 읽기 시작할 때: `status: "READING"`, `startDate: "YYYY-MM-DD"`
   - 완독했을 때: `status: "DONE"`, `endDate: "YYYY-MM-DD"`, `star`와 `## 메모` 추가
   - 중단했을 때: `status: "GIVE_UP"`, `endDate: "YYYY-MM-DD"`
3. **모바일/웹에서 즉시 수정하기**:
   - 배포된 사이트에서 책을 클릭한 뒤 하단의 **GitHub에서 수정** 링크를 누르면 해당 `.md` 파일 편집 화면으로 바로 이동합니다.
   - GitHub 모바일 앱이나 Obsidian(Git 플러그인 연동)으로도 동일하게 관리할 수 있습니다.
4. **태그 단순화**:
   - 기존 북모리에서 가져온 태그는 서점 분류 기준이라 세분화되어 있습니다. 앞으로 추가하는 책은 `#SF`, `#한국소설`, `#추리`, `#역사`, `#경제`, `#철학`처럼 본인이 검색하기 쉬운 2~4개 태그로 통일하면 필터링과 검색이 훨씬 편해집니다.
5. **재독(2회독 이상) 기록**:
   - 같은 책을 다시 읽을 때는 `startDate`/`endDate`를 최신 회독으로 갱신하고, 본문 `## 메모`에 `### 2회독 (2027-01)`처럼 소제목을 나눠 누적하는 방식이 가장 단순하고 보기 좋습니다.
6. **README.md 최신화**:
   - GitHub Pages 사이트는 푸시할 때마다 자동 갱신되지만, 저장소 대문 `README.md`의 통계/최근 완독 표는 로컬에서 `python3 scripts/build.py`를 실행해 커밋할 때 갱신됩니다. (`add_book.py`를 쓰면 자동으로 실행됩니다.)
