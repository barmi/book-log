# Book Log

`books/` 하위 연도·상태별 마크다운 파일(`YYYY/YYYY-MM-DD-<ISBN>.md`)로 관리하는 개인 독서 기록 저장소입니다.  
`main` 브랜치에 마크다운 파일을 추가·수정해 푸시하면 GitHub Actions가 자동으로 `data/books.json`을 빌드해 GitHub Pages에 배포합니다.

- **GitHub Pages**: https://barmi.github.io/book-log/
- **도서 전체 인덱스**: [`books/README.md`](books/README.md)
- **운영 및 표지 관리 가이드**: [`GUIDE.md`](GUIDE.md)

<!-- BOOK_LOG_STATS:START -->
> 마지막 업데이트: `2026-11-28` · 기록 기간: `2023-12-30` ~ `2026-11-25`

### 독서 현황

- **전체 도서**: 65권 (완독 56 · 읽는 중 2 · 읽기 전 3 · 중단 4)
- **독서 형태**: 오디오북 51권 · 전자책 14권
- **연도별 완독**: 2024년 15권 · 2025년 19권 · 2026년 22권

### 읽는 중인 책

- **[아르테미스](books/reading/2026-08-01-9788925588711.md)** — 앤디 위어 · 전자책 (2026-08-01~)
- **[수확자](books/reading/2026-02-04-9788932923048.md)** — 닐 셔스터먼 · 전자책 (2026-02-04~)

### 최근 완독한 책

| 표지 | 제목 | 저자 | 형태 | 완독일 |
|:---:|---|---|:---:|:---:|
| <img src="https://search1.kakaocdn.net/thumb/R120x174.q85/?fname=http%3A%2F%2Ft1.daumcdn.net%2Flbook%2Fimage%2F6925487%3Ftimestamp%3D20261127121109" width="42" alt="" /> | [시지프 신화](books/2026/2026-11-25-9791139723731.md) | 알베르 카뮈 | 오디오북 | 2026-11-25 |
| <img src="https://image.yes24.com/goods/145242086/xl" width="42" alt="" /> | [오디세이아](books/2026/2026-11-11-9791139721973.md) | 호메로스 | 오디오북 | 2026-11-11 |
| <img src="https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/9788972597001.jpg" width="42" alt="" /> | [체 게바라](books/2026/2026-11-03-9788972597001.md) | - | 전자책 | 2026-11-03 |
| <img src="https://image.aladin.co.kr/product/35598/7/cover500/k632036994_1.jpg" width="42" alt="" /> | [설자은, 불꽃을 쫓다](books/2026/2026-08-01-9791141601638.md) | 정세랑 | 전자책 | 2026-08-01 |
| <img src="https://image.yes24.com/goods/117985779/xl" width="42" alt="" /> | [장하준의 경제학 강의](books/2026/2026-07-24-9788960519770.md) | 장하준 | 오디오북 | 2026-07-24 |
| <img src="https://image.yes24.com/goods/63833711/xl" width="42" alt="" /> | [사회주의 사상가들이 꿈꾼 유토피아](books/2026/2026-06-26-9788935668007.md) | 강대석 | 오디오북 | 2026-06-26 |
| <img src="https://image.yes24.com/goods/178054322/xl" width="42" alt="" /> | [세종의 나라 2](books/2026/2026-06-11-9791167764126.md) | 김진명 | 오디오북 | 2026-06-11 |
| <img src="https://image.yes24.com/goods/178054374/xl" width="42" alt="" /> | [세종의 나라 1](books/2026/2026-05-28-9791167764119.md) | 김진명 | 오디오북 | 2026-05-28 |
| <img src="https://image.yes24.com/goods/147047691/xl" width="42" alt="" /> | [아이들의 집](books/2026/2026-05-19-9791170403265.md) | 정보라 | 오디오북 | 2026-05-19 |
| <img src="https://image.yes24.com/goods/181021798/xl" width="42" alt="" /> | [붉은 칼](books/2026/2026-05-01-9791168343641.md) | 정보라 | 오디오북 | 2026-05-01 |

<!-- BOOK_LOG_STATS:END -->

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
