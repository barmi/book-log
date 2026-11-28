const REPO_OWNER = "barmi";
const REPO_NAME = "book-log";
const REPO_BASE = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
const REPO_EDIT_BASE = `${REPO_BASE}/edit/main/`;
const REPO_NEW_BASE = `${REPO_BASE}/new/main`;
const REPO_ISSUE_NEW = `${REPO_BASE}/issues/new`;

const STORAGE_KEYS = {
  kakao: "booklog_kakao_rest_key",
  aladin: "booklog_aladin_ttb_key",
};

const STATUS_META = {
  ALL: { label: "전체", badgeClass: "" },
  DONE: { label: "완독", badgeClass: "badge-done" },
  READING: { label: "읽는 중", badgeClass: "badge-reading" },
  NOT_STARTED: { label: "읽기 전", badgeClass: "" },
  GIVE_UP: { label: "중단", badgeClass: "badge-giveup" },
};

const TYPE_LABELS = {
  audioBook: "오디오북",
  eBook: "전자책",
  paperBook: "종이책",
};

const FALLBACK_COVER =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300">
      <rect width="200" height="300" fill="#e5dfd5"/>
      <text x="100" y="155" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#6a6258">No Cover</text>
    </svg>`
  );

const state = {
  data: null,
  isbnSet: new Set(),
  view: "shelf",
  status: "ALL",
  year: "ALL",
  bookType: "ALL",
  sort: "default",
  query: "",
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth() + 1,
  calMode: "done",
  regDescription: "",
};

const els = {
  navLinks: [...document.querySelectorAll(".nav-list a[data-view]")],
  views: {
    shelf: document.getElementById("view-shelf"),
    calendar: document.getElementById("view-calendar"),
    discover: document.getElementById("view-discover"),
  },
  dateRange: document.getElementById("dateRange"),
  statsSummary: document.getElementById("statsSummary"),
  statusTabs: document.getElementById("statusTabs"),
  searchInput: document.getElementById("searchInput"),
  yearFilter: document.getElementById("yearFilter"),
  typeFilter: document.getElementById("typeFilter"),
  sortSelect: document.getElementById("sortSelect"),
  resultCount: document.getElementById("resultCount"),
  bookGrid: document.getElementById("bookGrid"),
  emptyState: document.getElementById("emptyState"),
  footerMeta: document.getElementById("footerMeta"),
  // Calendar
  calPrevBtn: document.getElementById("calPrevBtn"),
  calNextBtn: document.getElementById("calNextBtn"),
  calYearSelect: document.getElementById("calYearSelect"),
  calMonthSelect: document.getElementById("calMonthSelect"),
  calLatestBtn: document.getElementById("calLatestBtn"),
  calModeSelect: document.getElementById("calModeSelect"),
  calMonthSummary: document.getElementById("calMonthSummary"),
  calYearStrip: document.getElementById("calYearStrip"),
  calendarGrid: document.getElementById("calendarGrid"),
  calListTitle: document.getElementById("calListTitle"),
  calendarMonthList: document.getElementById("calendarMonthList"),
  // Discover
  isbnQuickForm: document.getElementById("isbnQuickForm"),
  isbnQuickInput: document.getElementById("isbnQuickInput"),
  isbnQuickPreview: document.getElementById("isbnQuickPreview"),
  discoverSearchForm: document.getElementById("discoverSearchForm"),
  discoverQuery: document.getElementById("discoverQuery"),
  activeSearchEngine: document.getElementById("activeSearchEngine"),
  shortcutAladin: document.getElementById("shortcutAladin"),
  shortcutYes24: document.getElementById("shortcutYes24"),
  shortcutKyobo: document.getElementById("shortcutKyobo"),
  kakaoKeyInput: document.getElementById("kakaoKeyInput"),
  aladinKeyInput: document.getElementById("aladinKeyInput"),
  saveApiKeysBtn: document.getElementById("saveApiKeysBtn"),
  clearApiKeysBtn: document.getElementById("clearApiKeysBtn"),
  apiSaveStatus: document.getElementById("apiSaveStatus"),
  discoverStatus: document.getElementById("discoverStatus"),
  discoverResults: document.getElementById("discoverResults"),
  // Book Detail Dialog
  dialog: document.getElementById("bookDialog"),
  dialogBadges: document.getElementById("dialogBadges"),
  dialogCover: document.getElementById("dialogCover"),
  dialogTitle: document.getElementById("dialogTitle"),
  dialogAuthors: document.getElementById("dialogAuthors"),
  dialogMeta: document.getElementById("dialogMeta"),
  dialogNotesSection: document.getElementById("dialogNotesSection"),
  dialogNotes: document.getElementById("dialogNotes"),
  dialogDescriptionDetails: document.getElementById("dialogDescriptionDetails"),
  dialogDescription: document.getElementById("dialogDescription"),
  dialogTags: document.getElementById("dialogTags"),
  dialogLink: document.getElementById("dialogLink"),
  dialogEditLink: document.getElementById("dialogEditLink"),
  // Register Dialog
  regDialog: document.getElementById("registerDialog"),
  regCoverPreview: document.getElementById("regCoverPreview"),
  regUseKyoboCoverBtn: document.getElementById("regUseKyoboCoverBtn"),
  regPathPreview: document.getElementById("regPathPreview"),
  regTitle: document.getElementById("regTitle"),
  regIsbn: document.getElementById("regIsbn"),
  regAuthors: document.getElementById("regAuthors"),
  regPublisher: document.getElementById("regPublisher"),
  regStatus: document.getElementById("regStatus"),
  regBookType: document.getElementById("regBookType"),
  regStar: document.getElementById("regStar"),
  regStartDate: document.getElementById("regStartDate"),
  regEndDate: document.getElementById("regEndDate"),
  regPages: document.getElementById("regPages"),
  regCoverUrl: document.getElementById("regCoverUrl"),
  regLink: document.getElementById("regLink"),
  regTags: document.getElementById("regTags"),
  regNotes: document.getElementById("regNotes"),
  regGithubIssueBtn: document.getElementById("regGithubIssueBtn"),
  regGithubNewFileBtn: document.getElementById("regGithubNewFileBtn"),
  regCopyMdBtn: document.getElementById("regCopyMdBtn"),
  regCopyFeedback: document.getElementById("regCopyFeedback"),
};

function todayYmd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function cleanIsbn(raw) {
  return String(raw || "").replace(/[^0-9Xx]/g, "").toUpperCase();
}

function kyoboCoverUrl(isbn) {
  const digits = cleanIsbn(isbn);
  return digits.length === 13
    ? `https://contents.kyobobook.co.kr/sih/fit-in/458x0/pdt/${digits}.jpg`
    : "";
}

function getStoredKey(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function setStoredKey(key, val) {
  try {
    if (val) localStorage.setItem(key, val);
    else localStorage.removeItem(key);
  } catch {
    // Ignore storage restriction
  }
}

function setupDialogLightDismissFallback(dialog) {
  if ("closedBy" in HTMLDialogElement.prototype) return;

  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const isDialogContent =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (isDialogContent) return;
    dialog.close();
  });
}

function createBadge(text, extraClass = "") {
  const span = document.createElement("span");
  span.className = extraClass ? `badge ${extraClass}` : "badge";
  span.textContent = text;
  return span;
}

/* ==================== Navigation ==================== */
function setView(viewName) {
  const target = els.views[viewName] ? viewName : "shelf";
  state.view = target;

  for (const [name, section] of Object.entries(els.views)) {
    section.hidden = name !== target;
  }

  for (const link of els.navLinks) {
    if (link.dataset.view === target) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }

  if (target === "calendar" && state.data) {
    renderCalendar();
  }
}

function syncViewFromHash() {
  const hash = location.hash.replace(/^#/, "");
  if (hash && els.views[hash]) {
    setView(hash);
  } else {
    setView("shelf");
  }
}

/* ==================== Safe Markdown Rendering ==================== */
function appendInlineMarkdown(parent, text) {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g;
  let lastIndex = 0;
  for (const match of text.matchAll(tokenRegex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      parent.append(document.createTextNode(text.slice(lastIndex, start)));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.append(strong);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.append(code);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      const em = document.createElement("em");
      em.textContent = token.slice(1, -1);
      parent.append(em);
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        const a = document.createElement("a");
        a.href = linkMatch[2];
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = linkMatch[1];
        parent.append(a);
      } else {
        parent.append(document.createTextNode(token));
      }
    }
    lastIndex = start + token.length;
  }
  if (lastIndex < text.length) {
    parent.append(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderSafeMarkdown(container, mdText) {
  const nodes = [];
  const lines = mdText.replace(/\r\n/g, "\n").split("\n");
  let listEl = null;

  const flushList = () => {
    if (listEl) {
      nodes.push(listEl);
      listEl = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const h = document.createElement("h4");
      appendInlineMarkdown(h, headingMatch[1]);
      nodes.push(h);
      continue;
    }

    const listMatch = line.match(/^[-*]\s+(.+)$/);
    if (listMatch) {
      if (!listEl) listEl = document.createElement("ul");
      const li = document.createElement("li");
      appendInlineMarkdown(li, listMatch[1]);
      listEl.append(li);
      continue;
    }

    const quoteMatch = line.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      flushList();
      const bq = document.createElement("blockquote");
      appendInlineMarkdown(bq, quoteMatch[1]);
      nodes.push(bq);
      continue;
    }

    flushList();
    const p = document.createElement("p");
    appendInlineMarkdown(p, line);
    nodes.push(p);
  }

  flushList();
  container.replaceChildren(...nodes);
}

/* ==================== Shelf View ==================== */
function renderSummary(meta) {
  const start = meta.dateRange?.start ?? "";
  const end = meta.dateRange?.end ?? "";
  els.dateRange.textContent =
    start && end ? `${start} ~ ${end} · Markdown 독서 아카이브` : "Markdown 독서 아카이브";

  const statusCounts = meta.countsByStatus ?? {};
  const typeCounts = meta.countsByType ?? {};
  const stats = [
    { label: "전체", value: `${meta.totalBooks}권` },
    { label: "완독", value: `${statusCounts.DONE ?? 0}권` },
    { label: "읽는 중", value: `${statusCounts.READING ?? 0}권` },
    { label: "오디오북", value: `${typeCounts.audioBook ?? 0}권` },
    { label: "전자책", value: `${typeCounts.eBook ?? 0}권` },
  ];

  els.statsSummary.replaceChildren(
    ...stats.map(({ label, value }) => {
      const wrap = document.createElement("div");
      wrap.className = "stat-item";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      wrap.append(dt, dd);
      return wrap;
    })
  );

  els.footerMeta.textContent = `books/ 기반 자동 빌드 · 마지막 업데이트 ${meta.updatedAt}`;
}

function renderStatusTabs(meta) {
  const counts = meta.countsByStatus ?? {};
  const keys = ["ALL", "DONE", "READING", "NOT_STARTED", "GIVE_UP"];

  const buttons = keys.map((key) => {
    const count = key === "ALL" ? meta.totalBooks : counts[key] ?? 0;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "status-tab";
    btn.dataset.status = key;
    btn.setAttribute("aria-pressed", String(state.status === key));

    const labelSpan = document.createElement("span");
    labelSpan.textContent = STATUS_META[key].label;
    const countSpan = document.createElement("span");
    countSpan.className = "tab-count";
    countSpan.textContent = String(count);

    btn.append(labelSpan, countSpan);
    btn.addEventListener("click", () => {
      state.status = key;
      for (const tab of els.statusTabs.querySelectorAll(".status-tab")) {
        tab.setAttribute("aria-pressed", String(tab.dataset.status === key));
      }
      renderBooks();
    });
    return btn;
  });

  els.statusTabs.replaceChildren(...buttons);
}

function populateYearFilter(books) {
  const years = [...new Set(books.map((b) => b.year).filter(Boolean))].sort((a, b) =>
    b.localeCompare(a)
  );
  for (const year of years) {
    const opt = document.createElement("option");
    opt.value = year;
    opt.textContent = `${year}년`;
    els.yearFilter.append(opt);
  }
}

function getFilteredBooks() {
  const books = state.data?.books ?? [];
  const q = state.query.trim().toLowerCase();

  const filtered = books.filter((book) => {
    if (state.status !== "ALL" && book.status !== state.status) return false;
    if (state.year !== "ALL" && book.year !== state.year) return false;
    if (state.bookType !== "ALL" && book.bookType !== state.bookType) return false;

    if (q) {
      const haystack = [
        book.title,
        ...(book.authors ?? []),
        ...(book.translators ?? []),
        book.publisher,
        book.isbn,
        ...(book.tags ?? []),
        book.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  if (state.sort === "default") return filtered;

  return [...filtered].sort((a, b) => {
    const dateA = a.endDate || a.startDate || "";
    const dateB = b.endDate || b.startDate || "";

    switch (state.sort) {
      case "newest":
        return dateB.localeCompare(dateA) || a.title.localeCompare(b.title, "ko");
      case "oldest":
        return dateA.localeCompare(dateB) || a.title.localeCompare(b.title, "ko");
      case "title":
        return a.title.localeCompare(b.title, "ko");
      case "author":
        return (a.authors?.[0] ?? "").localeCompare(b.authors?.[0] ?? "", "ko");
      default:
        return 0;
    }
  });
}

function formatDateLabel(book) {
  if (book.status === "DONE" && book.endDate) return book.endDate;
  if (book.status === "READING" && book.startDate) return `${book.startDate}~`;
  if (book.status === "GIVE_UP" && book.endDate) return `${book.endDate} 중단`;
  return book.startDate || "";
}

function openBookDialog(book) {
  const statusInfo = STATUS_META[book.status] ?? { label: book.status, badgeClass: "" };
  const typeLabel = TYPE_LABELS[book.bookType] ?? book.bookType;

  els.dialogBadges.replaceChildren(
    createBadge(statusInfo.label, statusInfo.badgeClass),
    createBadge(typeLabel)
  );

  els.dialogCover.src = book.cover || FALLBACK_COVER;
  els.dialogCover.alt = `${book.title} 표지`;
  els.dialogCover.onerror = () => {
    els.dialogCover.src = FALLBACK_COVER;
  };

  els.dialogTitle.textContent = book.title;

  const authorParts = [];
  if (book.authors?.length) authorParts.push(book.authors.join(", "));
  if (book.translators?.length) authorParts.push(`옮김: ${book.translators.join(", ")}`);
  els.dialogAuthors.textContent = authorParts.join(" · ");

  const metaPairs = [];
  if (book.publisher) metaPairs.push(["출판사", book.publisher]);
  if (book.startDate || book.endDate) {
    const period = [book.startDate, book.endDate].filter(Boolean).join(" ~ ");
    metaPairs.push(["독서 기간", period]);
  }
  if (book.star) metaPairs.push(["평점", `★ ${book.star.toFixed(1)}`]);
  if (book.pages) metaPairs.push(["분량", `${book.pages}쪽`]);
  if (book.isbn) metaPairs.push(["ISBN", book.isbn]);

  els.dialogMeta.replaceChildren(
    ...metaPairs.flatMap(([key, val]) => {
      const dt = document.createElement("dt");
      dt.textContent = key;
      const dd = document.createElement("dd");
      dd.textContent = val;
      return [dt, dd];
    })
  );

  if (book.notes) {
    renderSafeMarkdown(els.dialogNotes, book.notes);
    els.dialogNotesSection.hidden = false;
  } else {
    els.dialogNotesSection.hidden = true;
  }

  if (book.description) {
    els.dialogDescription.textContent = book.description;
    els.dialogDescriptionDetails.open = !book.notes;
    els.dialogDescriptionDetails.hidden = false;
  } else {
    els.dialogDescriptionDetails.hidden = true;
  }

  const tags = (book.tags ?? []).slice(0, 10);
  els.dialogTags.replaceChildren(
    ...tags.map((tag) => {
      const li = document.createElement("li");
      li.textContent = `#${tag}`;
      return li;
    })
  );
  els.dialogTags.hidden = tags.length === 0;

  if (book.link) {
    els.dialogLink.href = book.link;
    els.dialogLink.hidden = false;
  } else {
    els.dialogLink.hidden = true;
  }

  if (book.sourcePath) {
    const encodedPath = book.sourcePath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    els.dialogEditLink.href = `${REPO_EDIT_BASE}${encodedPath}`;
    els.dialogEditLink.hidden = false;
  } else {
    els.dialogEditLink.hidden = true;
  }

  els.dialog.showModal();
}

function renderBooks() {
  const books = getFilteredBooks();
  const total = state.data?.books?.length ?? 0;

  els.resultCount.textContent =
    books.length === total
      ? `총 ${total}권`
      : `전체 ${total}권 중 ${books.length}권 표시`;

  els.emptyState.hidden = books.length > 0;

  const fragment = document.createDocumentFragment();
  books.forEach((book, index) => {
    const article = document.createElement("article");
    article.className = "book-card";

    const img = document.createElement("img");
    img.src = book.cover || FALLBACK_COVER;
    img.alt = `${book.title} 표지`;
    img.width = 200;
    img.height = 300;
    img.referrerPolicy = "no-referrer";
    if (index === 0) {
      img.fetchPriority = "high";
    } else if (index >= 8) {
      img.loading = "lazy";
    }
    img.addEventListener(
      "error",
      () => {
        img.src = FALLBACK_COVER;
      },
      { once: true }
    );

    const header = document.createElement("header");
    const badges = document.createElement("div");
    badges.className = "card-badges";
    const statusInfo = STATUS_META[book.status] ?? { label: book.status, badgeClass: "" };
    badges.append(
      createBadge(statusInfo.label, statusInfo.badgeClass),
      createBadge(TYPE_LABELS[book.bookType] ?? book.bookType)
    );
    if (book.notes) {
      badges.append(createBadge("메모", "badge-note"));
    }

    const h3 = document.createElement("h3");
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "card-trigger";
    trigger.textContent = book.title;
    trigger.addEventListener("click", () => openBookDialog(book));
    h3.append(trigger);
    header.append(badges, h3);

    const meta = document.createElement("div");
    meta.className = "book-meta";

    const author = document.createElement("span");
    author.className = "book-author";
    author.textContent = (book.authors ?? []).join(", ") || "-";

    const dateRow = document.createElement("span");
    dateRow.className = "book-date";
    const dateText = document.createElement("span");
    dateText.textContent = formatDateLabel(book);
    dateRow.append(dateText);

    if (book.star) {
      const starSpan = document.createElement("span");
      starSpan.className = "book-star";
      starSpan.textContent = `★ ${book.star.toFixed(1)}`;
      dateRow.append(starSpan);
    }

    meta.append(author, dateRow);
    article.append(img, header, meta);
    fragment.append(article);
  });

  els.bookGrid.replaceChildren(fragment);
}

/* ==================== Calendar View ==================== */
function getLatestRecordYearMonth() {
  const books = state.data?.books ?? [];
  const dates = books
    .map((b) => (b.status === "DONE" ? b.endDate : b.startDate))
    .filter(Boolean)
    .sort()
    .reverse();
  if (dates.length) {
    const [y, m] = dates[0].split("-").map(Number);
    return { year: y, month: m };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function initCalendarControls() {
  const books = state.data?.books ?? [];
  const years = new Set([new Date().getFullYear()]);
  for (const b of books) {
    if (b.startDate) years.add(Number(b.startDate.slice(0, 4)));
    if (b.endDate) years.add(Number(b.endDate.slice(0, 4)));
  }
  const sortedYears = [...years].filter(Boolean).sort((a, b) => b - a);
  els.calYearSelect.replaceChildren(
    ...sortedYears.map((y) => {
      const opt = document.createElement("option");
      opt.value = String(y);
      opt.textContent = `${y}년`;
      return opt;
    })
  );

  els.calMonthSelect.replaceChildren(
    ...Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const opt = document.createElement("option");
      opt.value = String(m);
      opt.textContent = `${m}월`;
      return opt;
    })
  );

  const latest = getLatestRecordYearMonth();
  state.calYear = latest.year;
  state.calMonth = latest.month;
}

function getCalendarEntriesForMonth(year, month) {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const byDay = new Map();
  const uniqueBooks = new Map();

  for (const book of state.data?.books ?? []) {
    if (book.status === "DONE" && book.endDate?.startsWith(prefix)) {
      const day = Number(book.endDate.slice(8, 10));
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ book, kind: "done" });
      uniqueBooks.set(book.id, book);
    }

    if (state.calMode === "all" && book.startDate?.startsWith(prefix)) {
      // Avoid duplicate entry on same day if startDate === endDate
      if (book.status === "DONE" && book.startDate === book.endDate) continue;
      const day = Number(book.startDate.slice(8, 10));
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ book, kind: "start" });
      uniqueBooks.set(book.id, book);
    }
  }

  return { byDay, books: [...uniqueBooks.values()] };
}

function renderYearStrip(year) {
  const counts = Array(12).fill(0);
  for (const book of state.data?.books ?? []) {
    if (book.status === "DONE" && book.endDate?.startsWith(`${year}-`)) {
      const m = Number(book.endDate.slice(5, 7));
      if (m >= 1 && m <= 12) counts[m - 1] += 1;
    }
  }

  const buttons = counts.map((cnt, idx) => {
    const m = idx + 1;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = cnt > 0 ? "year-strip-btn has-books" : "year-strip-btn";
    btn.setAttribute("aria-pressed", String(state.calMonth === m));

    const label = document.createElement("span");
    label.textContent = `${m}월`;
    const num = document.createElement("strong");
    num.textContent = `${cnt}`;
    btn.append(label, num);

    btn.addEventListener("click", () => {
      state.calMonth = m;
      renderCalendar();
    });
    return btn;
  });

  els.calYearStrip.replaceChildren(...buttons);
}

function renderCalendar() {
  const { calYear: year, calMonth: month } = state;
  els.calYearSelect.value = String(year);
  els.calMonthSelect.value = String(month);
  renderYearStrip(year);

  const { byDay, books } = getCalendarEntriesForMonth(year, month);
  const doneCount = books.filter(
    (b) => b.status === "DONE" && b.endDate?.startsWith(`${year}-${String(month).padStart(2, "0")}-`)
  ).length;
  els.calMonthSummary.textContent =
    state.calMode === "done"
      ? `${year}년 ${month}월 · 완독 ${doneCount}권`
      : `${year}년 ${month}월 · 완독 ${doneCount}권 / 관련 기록 ${books.length}권`;

  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const todayStr = todayYmd();

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstWeekday + 1;
    const cell = document.createElement("div");

    if (dayNum < 1 || dayNum > daysInMonth) {
      cell.className = "cal-cell is-empty";
      fragment.append(cell);
      continue;
    }

    const weekday = i % 7;
    const ymd = `${year}-${String(month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    cell.className = "cal-cell";
    if (weekday === 0) cell.classList.add("is-sun");
    if (weekday === 6) cell.classList.add("is-sat");
    if (ymd === todayStr) cell.classList.add("is-today");

    const dayHeader = document.createElement("div");
    dayHeader.className = "cal-day-num";
    const numSpan = document.createElement("span");
    numSpan.textContent = String(dayNum);
    dayHeader.append(numSpan);

    const entries = byDay.get(dayNum) ?? [];
    if (entries.length > 2) {
      const more = document.createElement("span");
      more.className = "cal-more-badge";
      more.textContent = `+${entries.length - 2}`;
      dayHeader.append(more);
    }

    cell.append(dayHeader);

    if (entries.length) {
      const coversWrap = document.createElement("div");
      coversWrap.className = "cal-covers";
      for (const { book, kind } of entries.slice(0, 2)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = kind === "start" ? "cal-book-btn is-start-marker" : "cal-book-btn";
        btn.title = `${book.title} (${kind === "start" ? "시작" : "완독"})`;
        btn.setAttribute("aria-label", `${book.title} 상세 보기`);

        const img = document.createElement("img");
        img.src = book.cover || FALLBACK_COVER;
        img.alt = `${book.title} 표지`;
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        img.addEventListener(
          "error",
          () => {
            img.src = FALLBACK_COVER;
          },
          { once: true }
        );

        btn.append(img);
        btn.addEventListener("click", () => openBookDialog(book));
        coversWrap.append(btn);
      }
      cell.append(coversWrap);
    }

    fragment.append(cell);
  }

  els.calendarGrid.replaceChildren(fragment);

  // Monthly book list below grid
  els.calListTitle.textContent = `${year}년 ${month}월 독서 목록 (${books.length}권)`;
  if (!books.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "이 달에 기록된 도서가 없습니다.";
    els.calendarMonthList.replaceChildren(empty);
    return;
  }

  const listFrag = document.createDocumentFragment();
  for (const book of books) {
    const card = document.createElement("article");
    card.className = "cal-list-card";

    const img = document.createElement("img");
    img.src = book.cover || FALLBACK_COVER;
    img.alt = `${book.title} 표지`;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      img.src = FALLBACK_COVER;
    }, { once: true });

    const info = document.createElement("div");
    const badges = document.createElement("div");
    badges.className = "card-badges";
    const statusInfo = STATUS_META[book.status] ?? { label: book.status, badgeClass: "" };
    badges.append(
      createBadge(statusInfo.label, statusInfo.badgeClass),
      createBadge(TYPE_LABELS[book.bookType] ?? book.bookType)
    );

    const h3 = document.createElement("h3");
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "card-trigger";
    trigger.textContent = book.title;
    trigger.addEventListener("click", () => openBookDialog(book));
    h3.append(trigger);

    const meta = document.createElement("div");
    meta.className = "book-meta";
    const authors = document.createElement("span");
    authors.textContent = (book.authors ?? []).join(", ") || "-";
    const period = document.createElement("span");
    period.textContent = [book.startDate, book.endDate].filter(Boolean).join(" ~ ");
    meta.append(authors, period);

    info.append(badges, h3, meta);
    card.append(img, info);
    listFrag.append(card);
  }

  els.calendarMonthList.replaceChildren(listFrag);
}

/* ==================== Discover & Register View ==================== */
function updateActiveSearchEngineBadge() {
  const kakaoKey = getStoredKey(STORAGE_KEYS.kakao);
  const aladinKey = getStoredKey(STORAGE_KEYS.aladin);
  if (aladinKey) {
    els.activeSearchEngine.textContent = "알라딘 API";
  } else if (kakaoKey) {
    els.activeSearchEngine.textContent = "카카오 책 API";
  } else {
    els.activeSearchEngine.textContent = "Google Books (무료)";
  }
}

function updateBookstoreShortcuts(query) {
  const q = encodeURIComponent(query.trim());
  els.shortcutAladin.href = q
    ? `https://www.aladin.co.kr/search/wsearchresult.aspx?SearchTarget=Book&SearchWord=${q}`
    : "https://www.aladin.co.kr/search/wsearchresult.aspx?SearchTarget=Book";
  els.shortcutYes24.href = q
    ? `https://www.yes24.com/Product/Search?domain=BOOK&query=${q}`
    : "https://www.yes24.com/Product/Search?domain=BOOK";
  els.shortcutKyobo.href = q
    ? `https://search.kyobobook.co.kr/search?keyword=${q}`
    : "https://search.kyobobook.co.kr/search";
}

function fetchAladinJsonp(endpoint, params) {
  return new Promise((resolve, reject) => {
    const cbName = `__aladinCb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("알라딘 API 응답 시간 초과"));
    }, 10000);

    function cleanup() {
      clearTimeout(timer);
      delete window[cbName];
      script.remove();
    }

    window[cbName] = (data) => {
      cleanup();
      resolve(data);
    };

    const qs = new URLSearchParams({
      ...params,
      output: "js",
      Version: "20131101",
      Cover: "Big",
      callback: cbName,
    });
    script.src = `https://www.aladin.co.kr/ttb/api/${endpoint}?${qs.toString()}`;
    script.onerror = () => {
      cleanup();
      reject(new Error("알라딘 API 호출 실패 (TTBKey를 확인해 주세요)"));
    };
    document.head.append(script);
  });
}

async function searchBooksExternal(query, isIsbn = false) {
  const aladinKey = getStoredKey(STORAGE_KEYS.aladin);
  const kakaoKey = getStoredKey(STORAGE_KEYS.kakao);

  if (aladinKey) {
    const data = isIsbn
      ? await fetchAladinJsonp("ItemLookUp.aspx", {
          ttbkey: aladinKey,
          itemIdType: query.length === 13 ? "ISBN13" : "ISBN",
          ItemId: query,
        })
      : await fetchAladinJsonp("ItemSearch.aspx", {
          ttbkey: aladinKey,
          Query: query,
          QueryType: "Keyword",
          SearchTarget: "Book",
          MaxResults: "12",
        });

    return (data.item ?? []).map((item) => {
      const parts = String(item.author || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const authors = parts
        .filter((p) => !p.includes("(옮긴이)") && !p.includes("(역)"))
        .map((p) => p.replace(/\s*\(.*?\)/g, "").trim());
      const isbn = cleanIsbn(item.isbn13 || item.isbn);
      return {
        title: item.title || "",
        authors,
        publisher: item.publisher || "",
        publishedDate: item.pubDate || "",
        pages: item.subInfo?.itemPage || null,
        isbn,
        cover: item.cover || kyoboCoverUrl(isbn),
        link: item.link || "",
        description: item.description || "",
        tags: String(item.categoryName || "")
          .split(">")
          .map((s) => s.trim())
          .filter((s) => s && s !== "국내도서")
          .slice(0, 3),
        source: "알라딘",
      };
    });
  }

  if (kakaoKey) {
    const qs = new URLSearchParams({
      query,
      size: "12",
      ...(isIsbn ? { target: "isbn" } : {}),
    });
    const res = await fetch(`https://dapi.kakao.com/v3/search/book?${qs.toString()}`, {
      headers: { Authorization: `KakaoAK ${kakaoKey}` },
    });
    if (!res.ok) throw new Error(`카카오 API 오류 (HTTP ${res.status})`);
    const data = await res.json();
    return (data.documents ?? []).map((doc) => {
      const isbns = String(doc.isbn || "").split(/\s+/).filter(Boolean);
      const isbn = cleanIsbn(isbns.find((x) => x.length === 13) || isbns[0] || "");
      return {
        title: doc.title || "",
        authors: doc.authors || [],
        publisher: doc.publisher || "",
        publishedDate: (doc.datetime || "").slice(0, 10),
        pages: null,
        isbn,
        cover: doc.thumbnail || kyoboCoverUrl(isbn),
        link: doc.url || "",
        description: doc.contents || "",
        tags: [],
        source: "카카오",
      };
    });
  }

  // Default keyless search: Google Books API
  const qParam = isIsbn ? `isbn:${query}` : query;
  const qs = new URLSearchParams({ q: qParam, maxResults: "12" });
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?${qs.toString()}`);
  if (res.status === 429) {
    throw new Error(
      "Google Books 무료 요청 한도(429)에 도달했습니다. 위 '서점에서 바로 찾기'로 ISBN을 복사해 왼쪽에 입력하거나, 아래 설정에서 무료 카카오/알라딘 API 키를 등록해 보세요."
    );
  }
  if (!res.ok) throw new Error(`Google Books 오류 (HTTP ${res.status})`);
  const data = await res.json();

  return (data.items ?? []).map((item) => {
    const info = item.volumeInfo ?? {};
    const ids = info.industryIdentifiers ?? [];
    const isbn13 = ids.find((x) => x.type === "ISBN_13")?.identifier || "";
    const isbn = cleanIsbn(isbn13 || ids[0]?.identifier || "");
    const gbImg = (info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || "").replace(
      "http://",
      "https://"
    );
    const preferredCover = isbn.startsWith("97889") || isbn.startsWith("97911")
      ? kyoboCoverUrl(isbn)
      : gbImg || kyoboCoverUrl(isbn);

    return {
      title: info.title || "",
      authors: info.authors || [],
      publisher: info.publisher || "",
      publishedDate: info.publishedDate || "",
      pages: info.pageCount || null,
      isbn,
      cover: preferredCover,
      fallbackCover: gbImg,
      link: info.infoLink || "",
      description: info.description || "",
      tags: (info.categories || []).slice(0, 3),
      source: "Google Books",
    };
  });
}

function renderDiscoverResults(items) {
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "검색 결과가 없습니다. 다른 키워드나 ISBN으로 검색하거나 상단의 국내 서점 링크를 이용해 보세요.";
    els.discoverResults.replaceChildren(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const book of items) {
    const card = document.createElement("article");
    card.className = "discover-card";

    const img = document.createElement("img");
    img.src = book.cover || book.fallbackCover || FALLBACK_COVER;
    img.alt = `${book.title} 표지`;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      if (book.fallbackCover && img.src !== book.fallbackCover) {
        img.src = book.fallbackCover;
      } else {
        img.src = FALLBACK_COVER;
      }
    });

    const body = document.createElement("div");
    body.className = "discover-card-body";

    const badges = document.createElement("div");
    badges.className = "card-badges";
    badges.append(createBadge(book.source));
    if (book.isbn && state.isbnSet.has(book.isbn)) {
      badges.append(createBadge("서재에 등록됨", "badge-done"));
    }

    const h3 = document.createElement("h3");
    h3.textContent = book.title;

    const dl = document.createElement("dl");
    dl.className = "discover-meta-list";
    const metaRows = [
      ["저자", (book.authors ?? []).join(", ") || "-"],
      ["출판사", book.publisher || "-"],
      ["출간일", book.publishedDate || "-"],
      ["쪽수", book.pages ? `${book.pages}쪽` : "-"],
      ["ISBN", book.isbn || "-"],
    ];
    dl.append(
      ...metaRows.flatMap(([k, v]) => {
        const dt = document.createElement("dt");
        dt.textContent = k;
        const dd = document.createElement("dd");
        dd.textContent = v;
        return [dt, dd];
      })
    );

    body.append(badges, h3, dl);

    if (book.description) {
      const desc = document.createElement("p");
      desc.className = "discover-desc";
      desc.textContent = book.description;
      body.append(desc);
    }

    const actions = document.createElement("div");
    actions.className = "discover-card-actions";

    const regBtn = document.createElement("button");
    regBtn.type = "button";
    regBtn.className = "btn-primary btn-small";
    regBtn.textContent = "이 책으로 등록하기";
    regBtn.addEventListener("click", () => openRegisterDialog(book));
    actions.append(regBtn);

    if (book.link) {
      const link = document.createElement("a");
      link.className = "external-link";
      link.href = book.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "상세 보기 →";
      actions.append(link);
    }

    body.append(actions);
    card.append(img, body);
    frag.append(card);
  }

  els.discoverResults.replaceChildren(frag);
}

/* ==================== Registration Dialog & GitHub Links ==================== */
function computeCanonicalPath({ status, startDate, endDate, isbn, title }) {
  const ident = cleanIsbn(isbn) || (title || "new-book").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "new-book";
  if (status === "DONE") {
    const d = endDate || startDate || todayYmd();
    return `books/${d.slice(0, 4)}/${d}-${ident}.md`;
  }
  if (status === "READING") {
    const d = startDate || todayYmd();
    return `books/reading/${d}-${ident}.md`;
  }
  if (status === "GIVE_UP") {
    const d = endDate || startDate || todayYmd();
    return `books/dropped/${d}-${ident}.md`;
  }
  return `books/backlog/${ident}.md`;
}

function yamlQuote(str) {
  return `"${String(str || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function buildMarkdownFromForm() {
  const title = els.regTitle.value.trim();
  const isbn = cleanIsbn(els.regIsbn.value);
  const authors = els.regAuthors.value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const publisher = els.regPublisher.value.trim();
  const status = els.regStatus.value;
  const bookType = els.regBookType.value;
  const startDate = els.regStartDate.value;
  const endDate = els.regEndDate.value;
  const star = els.regStar.value.trim();
  const pages = els.regPages.value.trim();
  const cover = els.regCoverUrl.value.trim();
  const link = els.regLink.value.trim();
  const tags = els.regTags.value
    .split(",")
    .map((s) => s.replace(/^#/, "").trim())
    .filter(Boolean);
  const notes = els.regNotes.value.trim();

  const lines = ["---", `title: ${yamlQuote(title)}`];
  if (authors.length) {
    lines.push("authors:", ...authors.map((a) => `  - ${yamlQuote(a)}`));
  } else {
    lines.push("authors: []");
  }
  if (publisher) lines.push(`publisher: ${yamlQuote(publisher)}`);
  if (isbn) lines.push(`isbn: ${yamlQuote(isbn)}`);
  if (cover) lines.push(`cover: ${yamlQuote(cover)}`);
  if (link) lines.push(`link: ${yamlQuote(link)}`);
  if (pages) lines.push(`pages: ${Number(pages)}`);
  lines.push(`bookType: ${yamlQuote(bookType)}`);
  lines.push(`status: ${yamlQuote(status)}`);
  if (startDate) lines.push(`startDate: ${yamlQuote(startDate)}`);
  if (endDate) lines.push(`endDate: ${yamlQuote(endDate)}`);
  if (star) lines.push(`star: ${Number(star)}`);
  if (tags.length) {
    lines.push("tags:", ...tags.map((t) => `  - ${yamlQuote(t)}`));
  }
  lines.push("---", "", "## 메모", "");
  if (notes) lines.push(notes, "");
  if (state.regDescription) {
    lines.push("## 책 소개", "", state.regDescription, "");
  }

  const path = computeCanonicalPath({ status, startDate, endDate, isbn, title });
  return { path, markdown: lines.join("\n"), isbn, title, authors, publisher, status, bookType, startDate, endDate, star, cover, link, tags, notes };
}

function buildGithubIssueUrl(fields) {
  const params = new URLSearchParams({
    template: "add-book.yml",
    labels: "add-book",
    title: `[Book] ${fields.title || fields.isbn || "새 책 등록"}`,
  });
  if (fields.isbn) params.set("isbn", fields.isbn);
  if (fields.link) params.set("url", fields.link);
  params.set("status", fields.status);
  params.set("book_type", fields.bookType);
  if (fields.startDate) params.set("start_date", fields.startDate);
  if (fields.endDate) params.set("end_date", fields.endDate);
  if (fields.star) params.set("star", fields.star);
  if (fields.title) params.set("title", fields.title);
  if (fields.authors?.length) params.set("author", fields.authors.join(", "));
  if (fields.cover) params.set("cover", fields.cover);
  if (fields.tags?.length) params.set("tags", fields.tags.join(", "));
  if (fields.notes) params.set("memo", fields.notes);
  return `${REPO_ISSUE_NEW}?${params.toString()}`;
}

function syncRegisterDialogPreview() {
  const built = buildMarkdownFromForm();
  els.regPathPreview.textContent = built.path;

  const coverSrc = built.cover || FALLBACK_COVER;
  if (els.regCoverPreview.src !== coverSrc) {
    els.regCoverPreview.src = coverSrc;
  }

  els.regGithubIssueBtn.href = buildGithubIssueUrl(built);

  const newFileParams = new URLSearchParams({
    filename: built.path,
    value: built.markdown,
  });
  els.regGithubNewFileBtn.href = `${REPO_NEW_BASE}?${newFileParams.toString()}`;
}

function openRegisterDialog(book = {}) {
  const today = todayYmd();
  const isbn = cleanIsbn(book.isbn || "");
  state.regDescription = book.description || "";

  els.regTitle.value = book.title || "";
  els.regIsbn.value = isbn;
  els.regAuthors.value = (book.authors ?? []).join(", ");
  els.regPublisher.value = book.publisher || "";
  els.regStatus.value = book.status || "READING";
  els.regBookType.value = book.bookType || "audioBook";
  els.regStartDate.value = book.startDate || today;
  els.regEndDate.value = book.endDate || "";
  els.regStar.value = book.star ? String(book.star) : "";
  els.regPages.value = book.pages ? String(book.pages) : "";
  els.regCoverUrl.value = book.cover || kyoboCoverUrl(isbn);
  els.regLink.value = book.link || "";
  els.regTags.value = (book.tags ?? []).join(", ");
  els.regNotes.value = "";
  els.regCopyFeedback.textContent = "";

  els.regCoverPreview.onerror = () => {
    els.regCoverPreview.src = FALLBACK_COVER;
  };

  syncRegisterDialogPreview();
  els.regDialog.showModal();
}

async function handleIsbnQuickCheck(rawIsbn) {
  const isbn = cleanIsbn(rawIsbn);
  if (isbn.length !== 13 && isbn.length !== 10) {
    els.isbnQuickPreview.hidden = false;
    els.isbnQuickPreview.textContent = "13자리 ISBN 숫자를 입력해 주세요. (예: 9788954695978)";
    return;
  }

  const kyoboCover = kyoboCoverUrl(isbn);
  let matched = {
    title: "",
    authors: [],
    publisher: "",
    isbn,
    cover: kyoboCover,
    link: "",
    pages: null,
    description: "",
    tags: [],
  };

  // Try fetching metadata if available (never blocks ISBN registration if API fails)
  try {
    const hits = await searchBooksExternal(isbn, true);
    if (hits.length) {
      matched = { ...matched, ...hits[0], isbn };
      if (!matched.cover) matched.cover = kyoboCover;
    }
  } catch {
    // Fallback cleanly to Kyobo ISBN cover + GitHub Issue auto-lookup
  }

  const img = document.createElement("img");
  img.src = matched.cover || FALLBACK_COVER;
  img.alt = `${matched.title || isbn} 표지`;
  img.referrerPolicy = "no-referrer";
  img.addEventListener("error", () => {
    img.src = FALLBACK_COVER;
  });

  const info = document.createElement("div");
  info.className = "isbn-preview-info";

  const heading = document.createElement("h3");
  heading.textContent = matched.title || `ISBN ${isbn}`;

  const sub = document.createElement("p");
  if (matched.title) {
    sub.textContent = [matched.authors?.join(", "), matched.publisher, matched.isbn]
      .filter(Boolean)
      .join(" · ");
  } else {
    sub.textContent =
      "표지가 맞다면 아래 버튼으로 GitHub 이슈를 등록하세요. GitHub Actions가 알라딘에서 제목·저자·출판사·쪽수를 자동 조회해 등록합니다.";
  }

  const already = state.isbnSet.has(isbn)
    ? createBadge("이미 내 서재에 등록된 ISBN입니다", "badge-done")
    : null;

  const actions = document.createElement("div");
  actions.className = "isbn-preview-actions";

  const quickIssueLink = document.createElement("a");
  quickIssueLink.className = "btn-primary btn-small";
  quickIssueLink.target = "_blank";
  quickIssueLink.rel = "noopener noreferrer";
  quickIssueLink.textContent = "ISBN으로 GitHub 이슈 등록";
  quickIssueLink.href = buildGithubIssueUrl({
    isbn,
    title: matched.title,
    authors: matched.authors,
    cover: matched.cover,
    link: matched.link,
    status: "READING",
    bookType: "audioBook",
    startDate: todayYmd(),
  });

  const detailRegBtn = document.createElement("button");
  detailRegBtn.type = "button";
  detailRegBtn.className = "btn-secondary btn-small";
  detailRegBtn.textContent = "상세 입력 후 등록";
  detailRegBtn.addEventListener("click", () => openRegisterDialog(matched));

  actions.append(quickIssueLink, detailRegBtn);
  info.append(heading);
  if (already) info.append(already);
  info.append(sub, actions);

  els.isbnQuickPreview.replaceChildren(img, info);
  els.isbnQuickPreview.hidden = false;
}

/* ==================== Init ==================== */
async function init() {
  setupDialogLightDismissFallback(els.dialog);
  setupDialogLightDismissFallback(els.regDialog);

  window.addEventListener("hashchange", syncViewFromHash);

  // Shelf filters
  els.searchInput.addEventListener("input", (e) => {
    state.query = e.target.value;
    renderBooks();
  });
  els.yearFilter.addEventListener("change", (e) => {
    state.year = e.target.value;
    renderBooks();
  });
  els.typeFilter.addEventListener("change", (e) => {
    state.bookType = e.target.value;
    renderBooks();
  });
  els.sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderBooks();
  });

  // Calendar events
  els.calPrevBtn.addEventListener("click", () => {
    state.calMonth -= 1;
    if (state.calMonth < 1) {
      state.calMonth = 12;
      state.calYear -= 1;
    }
    renderCalendar();
  });
  els.calNextBtn.addEventListener("click", () => {
    state.calMonth += 1;
    if (state.calMonth > 12) {
      state.calMonth = 1;
      state.calYear += 1;
    }
    renderCalendar();
  });
  els.calYearSelect.addEventListener("change", (e) => {
    state.calYear = Number(e.target.value);
    renderCalendar();
  });
  els.calMonthSelect.addEventListener("change", (e) => {
    state.calMonth = Number(e.target.value);
    renderCalendar();
  });
  els.calLatestBtn.addEventListener("click", () => {
    const latest = getLatestRecordYearMonth();
    state.calYear = latest.year;
    state.calMonth = latest.month;
    renderCalendar();
  });
  els.calModeSelect.addEventListener("change", (e) => {
    state.calMode = e.target.value;
    renderCalendar();
  });

  // Discover: API key settings
  els.kakaoKeyInput.value = getStoredKey(STORAGE_KEYS.kakao);
  els.aladinKeyInput.value = getStoredKey(STORAGE_KEYS.aladin);
  updateActiveSearchEngineBadge();

  els.saveApiKeysBtn.addEventListener("click", () => {
    setStoredKey(STORAGE_KEYS.kakao, els.kakaoKeyInput.value.trim());
    setStoredKey(STORAGE_KEYS.aladin, els.aladinKeyInput.value.trim());
    updateActiveSearchEngineBadge();
    els.apiSaveStatus.textContent = "브라우저에 저장되었습니다.";
  });
  els.clearApiKeysBtn.addEventListener("click", () => {
    els.kakaoKeyInput.value = "";
    els.aladinKeyInput.value = "";
    setStoredKey(STORAGE_KEYS.kakao, "");
    setStoredKey(STORAGE_KEYS.aladin, "");
    updateActiveSearchEngineBadge();
    els.apiSaveStatus.textContent = "초기화되었습니다.";
  });

  // Discover: ISBN quick form (native submit = IME safe)
  els.isbnQuickForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await handleIsbnQuickCheck(els.isbnQuickInput.value);
  });

  // Discover: keyword search form (native submit = IME safe)
  els.discoverQuery.addEventListener("input", (e) => {
    updateBookstoreShortcuts(e.target.value);
  });

  els.discoverSearchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = els.discoverQuery.value.trim();
    updateBookstoreShortcuts(q);
    if (!q) return;

    const digits = cleanIsbn(q);
    const isIsbn = (digits.length === 13 || digits.length === 10) && /^[0-9-\sXx]+$/.test(q);

    els.discoverStatus.textContent = `"${q}" 검색 중...`;
    els.discoverResults.replaceChildren();
    try {
      const results = await searchBooksExternal(isIsbn ? digits : q, isIsbn);
      els.discoverStatus.textContent = `"${q}" 검색 결과 ${results.length}건`;
      renderDiscoverResults(results);
    } catch (err) {
      els.discoverStatus.textContent = err.message;
    }
  });

  // Register dialog live preview listeners
  for (const input of [
    els.regTitle,
    els.regIsbn,
    els.regAuthors,
    els.regPublisher,
    els.regStatus,
    els.regBookType,
    els.regStar,
    els.regStartDate,
    els.regEndDate,
    els.regPages,
    els.regCoverUrl,
    els.regLink,
    els.regTags,
    els.regNotes,
  ]) {
    input.addEventListener("input", syncRegisterDialogPreview);
    input.addEventListener("change", syncRegisterDialogPreview);
  }

  els.regStatus.addEventListener("change", () => {
    if (els.regStatus.value === "DONE" && !els.regEndDate.value) {
      els.regEndDate.value = todayYmd();
      syncRegisterDialogPreview();
    }
  });

  els.regUseKyoboCoverBtn.addEventListener("click", () => {
    const url = kyoboCoverUrl(els.regIsbn.value);
    if (url) {
      els.regCoverUrl.value = url;
      syncRegisterDialogPreview();
    }
  });

  els.regCopyMdBtn.addEventListener("click", async () => {
    const { markdown } = buildMarkdownFromForm();
    try {
      await navigator.clipboard.writeText(markdown);
      els.regCopyFeedback.textContent = "Markdown이 복사되었습니다!";
    } catch {
      els.regCopyFeedback.textContent = "복사에 실패했습니다.";
    }
  });

  try {
    const res = await fetch("data/books.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    state.isbnSet = new Set(
      (state.data.books ?? []).map((b) => cleanIsbn(b.isbn)).filter(Boolean)
    );
    renderSummary(state.data.meta);
    renderStatusTabs(state.data.meta);
    populateYearFilter(state.data.books);
    initCalendarControls();
    renderBooks();
    syncViewFromHash();
  } catch (err) {
    els.dateRange.textContent = "데이터를 불러오지 못했습니다.";
    els.emptyState.textContent = `data/books.json 로드 오류: ${err.message}`;
    els.emptyState.hidden = false;
  }
}

init();
