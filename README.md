# Book Log

`books/*.md` 마크다운 파일로 관리하는 개인 독서 기록 저장소입니다.  
`main` 브랜치에 마크다운 파일을 추가·수정해 푸시하면 GitHub Actions가 자동으로 `data/books.json`을 빌드해 GitHub Pages에 배포합니다.

- **GitHub Pages**: https://barmi.github.io/book-log/
- **도서 마크다운 목록**: [`books/`](books/)
- **운영 및 표지 관리 가이드**: [`GUIDE.md`](GUIDE.md)

<!-- BOOK_LOG_STATS:START -->
> 마지막 업데이트: `2026-11-28` · 기록 기간: `2023-12-30` ~ `2026-11-28`

### 독서 현황

- **전체 도서**: 63권 (완독 54 · 읽는 중 2 · 읽기 전 3 · 중단 4)
- **독서 형태**: 오디오북 50권 · 전자책 13권
- **연도별 완독**: 2024년 15권 · 2025년 19권 · 2026년 20권

### 읽는 중인 책

- **[아르테미스](books/아르테미스.md)** — 앤디 위어 · 전자책 (2026-08-01~)
- **[수확자](books/수확자.md)** — 닐 셔스터먼 · 전자책 (2026-02-04~)

### 최근 완독한 책

| 표지 | 제목 | 저자 | 형태 | 완독일 |
|:---:|---|---|:---:|:---:|
| <img src="https://image.yes24.com/goods/145242086/xl" width="42" alt="" /> | [오디세이아](books/오디세이아.md) | 호메로스 | 오디오북 | 2026-11-28 |
| <img src="https://image.aladin.co.kr/product/35598/7/cover500/k632036994_1.jpg" width="42" alt="" /> | [설자은, 불꽃을 쫓다](books/설자은-불꽃을-쫓다.md) | 정세랑 | 전자책 | 2026-08-01 |
| <img src="https://image.yes24.com/goods/117985779/xl" width="42" alt="" /> | [장하준의 경제학 강의](books/장하준의-경제학-강의.md) | 장하준 | 오디오북 | 2026-07-24 |
| <img src="https://image.yes24.com/goods/63833711/xl" width="42" alt="" /> | [사회주의 사상가들이 꿈꾼 유토피아](books/사회주의-사상가들이-꿈꾼-유토피아.md) | 강대석 | 오디오북 | 2026-06-26 |
| <img src="https://image.yes24.com/goods/178054322/xl" width="42" alt="" /> | [세종의 나라 2](books/세종의-나라-2.md) | 김진명 | 오디오북 | 2026-06-11 |
| <img src="https://image.yes24.com/goods/178054374/xl" width="42" alt="" /> | [세종의 나라 1](books/세종의-나라-1.md) | 김진명 | 오디오북 | 2026-05-28 |
| <img src="https://image.yes24.com/goods/147047691/xl" width="42" alt="" /> | [아이들의 집](books/아이들의-집.md) | 정보라 | 오디오북 | 2026-05-19 |
| <img src="https://image.yes24.com/goods/181021798/xl" width="42" alt="" /> | [붉은 칼](books/붉은-칼.md) | 정보라 | 오디오북 | 2026-05-01 |
| <img src="https://image.yes24.com/goods/101375809/xl" width="42" alt="" /> | [마션](books/마션.md) | 앤디 위어 | 오디오북 | 2026-04-25 |
| <img src="https://image.yes24.com/goods/96565175/xl" width="42" alt="" /> | [사이보그가 되다](books/사이보그가-되다.md) | 김초엽, 김원영 | 오디오북 | 2026-04-14 |

<!-- BOOK_LOG_STATS:END -->

## 새 책 기록 추가하기

### 방법 1: 서점 링크 또는 ISBN으로 자동 생성 (추천)

```bash
# 알라딘 / 예스24 / 교보문고 상품 페이지 URL로 표지·제목·ISBN 자동 추출
python3 scripts/add_book.py --url "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=..." --status READING --type eBook

# ISBN으로 조회 (교보문고 표지 자동 연결, ALADIN_TTB_KEY / KAKAO_REST_API_KEY 설정 시 상세 메타데이터까지 자동 입력)
python3 scripts/add_book.py --isbn 9788954695978 --status DONE --type audioBook

# 제목으로 검색해 추가
python3 scripts/add_book.py --search "프로젝트 헤일메리"
```

### 방법 2: 마크다운 파일 직접 추가/수정

1. [`books/_template.md`](books/_template.md)를 복사해 `books/책-제목.md`로 저장합니다. (GitHub 웹 UI에서도 바로 작성·수정 가능)
2. `cover`는 아래 중 편한 방식을 사용합니다.
   - **ISBN만 알 때 (API 키 불필요)**: `https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/<ISBN13>.jpg`
   - **서점 페이지에서 복사**: 알라딘·예스24·교보문고 표지 이미지 주소 복사
3. 커밋 & 푸시하면 GitHub Pages가 자동으로 빌드·배포됩니다.

## 로컬 빌드 및 미리보기

```bash
# books/*.md -> data/books.json & README.md 갱신
python3 scripts/build.py

# 로컬 웹 서버로 확인
python3 -m http.server 8000
```
