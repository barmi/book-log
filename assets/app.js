const REPO_EDIT_BASE = "https://github.com/barmi/book-log/edit/main/";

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
  status: "ALL",
  year: "ALL",
  bookType: "ALL",
  sort: "default",
  query: "",
};

const els = {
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
};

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

  els.footerMeta.textContent = `books/*.md 기반 자동 빌드 · 마지막 업데이트 ${meta.updatedAt}`;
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

async function init() {
  setupDialogLightDismissFallback(els.dialog);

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

  try {
    const res = await fetch("data/books.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    renderSummary(state.data.meta);
    renderStatusTabs(state.data.meta);
    populateYearFilter(state.data.books);
    renderBooks();
  } catch (err) {
    els.dateRange.textContent = "데이터를 불러오지 못했습니다.";
    els.emptyState.textContent = `data/books.json 로드 오류: ${err.message}`;
    els.emptyState.hidden = false;
  }
}

init();
