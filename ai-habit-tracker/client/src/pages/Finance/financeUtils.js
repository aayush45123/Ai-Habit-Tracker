const CURRENCY_LOCALES = {
  INR: { locale: "en-IN", currency: "INR" },
  USD: { locale: "en-US", currency: "USD" },
  EUR: { locale: "de-DE", currency: "EUR" },
  GBP: { locale: "en-GB", currency: "GBP" },
};

export function formatCurrency(amount, currency = "INR") {
  const cfg = CURRENCY_LOCALES[currency] || CURRENCY_LOCALES.INR;
  const num = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: "currency",
      currency: cfg.currency,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

export function getTodayISO() {
  return getDaysAgoISO(0);
}

export function getDaysAgoISO(daysAgo = 0) {
  const now = new Date();
  now.setDate(now.getDate() - Number(daysAgo || 0));
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatShortDate(dateInput) {
  if (!dateInput) return "-";
  const str = String(dateInput).slice(0, 10);
  const d = new Date(`${str}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Parses CSV text into validated transaction row objects for import.
 * Expected columns (case-insensitive header): date, title, type, amount, category, merchant, notes
 */
export function parseTransactionsCsv(csvText) {
  const lines = String(csvText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const splitLine = (line) => {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const idx = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const iDate = idx(["date"]);
  const iTitle = idx(["title", "description", "name"]);
  const iType = idx(["type"]);
  const iAmount = idx(["amount", "value"]);
  const iCategory = idx(["category"]);
  const iMerchant = idx(["merchant", "payee", "recipient"]);
  const iNotes = idx(["note"]);

  if (iDate === -1 || iTitle === -1 || iAmount === -1) {
    throw new Error("CSV must contain Date, Title, and Amount columns.");
  }

  const rows = [];
  for (let r = 1; r < lines.length && rows.length < 500; r += 1) {
    const cols = splitLine(lines[r]);
    const rawDate = (cols[iDate] || "").slice(0, 10);
    const title = (cols[iTitle] || "").trim();
    const rawAmount = parseFloat(String(cols[iAmount] || "").replace(/[^0-9.-]/g, ""));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || !title || !Number.isFinite(rawAmount) || rawAmount === 0) {
      continue;
    }

    const rawType = iType !== -1 ? (cols[iType] || "").toLowerCase() : "";
    const type = rawType === "income" || rawAmount > 0 && rawType.includes("in") ? "income" : "expense";

    rows.push({
      date: rawDate,
      title: title.slice(0, 120),
      type,
      amount: Math.abs(rawAmount),
      categoryName: (iCategory !== -1 && cols[iCategory]) ? cols[iCategory].slice(0, 60) : (type === "income" ? "Other Income" : "Food & Dining"),
      merchant: iMerchant !== -1 ? (cols[iMerchant] || "").slice(0, 100) : "",
      notes: iNotes !== -1 ? (cols[iNotes] || "").slice(0, 500) : "",
      paymentMethod: "other",
    });
  }

  if (rows.length === 0) {
    throw new Error("No valid transaction rows found. Ensure dates use YYYY-MM-DD format.");
  }
  return rows;
}
