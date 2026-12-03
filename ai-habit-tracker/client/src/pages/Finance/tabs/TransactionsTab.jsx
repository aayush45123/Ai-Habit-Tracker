import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Plus,
  Search,
  Download,
  Upload,
  Copy,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../../../utils/api";
import { formatCurrency, formatShortDate, parseTransactionsCsv } from "../financeUtils";
import s from "../FinancePage.module.css";

export default function TransactionsTab({
  currency,
  categories,
  accounts,
  onOpenAddModal,
  onEditTransaction,
  onDataChanged,
  refreshKey,
}) {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const fileInputRef = useRef(null);

  const [filters, setFilters] = useState({
    search: "",
    type: "all",
    category: "all",
    accountId: "all",
    paymentMethod: "all",
    status: "all",
    startDate: "",
    endDate: "",
    sortBy: "date",
    sortOrder: "desc",
    page: 1,
  });

  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = { ...filters, limit: 15 };
      const res = await api.get("/finance/transactions", { params });
      setItems(res.data.items || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
      setSelectedIds([]);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions, refreshKey]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) setSelectedIds([]);
    else setSelectedIds(items.map((i) => i._id));
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this transaction?")) return;
    try {
      await api.delete(`/finance/transactions/${id}`);
      fetchTransactions();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Delete failed");
    }
  };

  const handleDuplicate = async (id) => {
    try {
      await api.post(`/finance/transactions/${id}/duplicate`);
      setNotice("Transaction duplicated.");
      fetchTransactions();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Duplicate failed");
    }
  };

  const handleBulkAction = async (action) => {
    if (selectedIds.length === 0) return;
    if (action === "delete" && !window.confirm(`Delete ${selectedIds.length} selected transactions?`)) return;
    try {
      const res = await api.post("/finance/transactions/bulk", { ids: selectedIds, action });
      setNotice(res.data.message);
      fetchTransactions();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Bulk action failed");
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get("/finance/transactions/export/csv", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `finance-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError("Failed to export CSV.");
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseTransactionsCsv(text);
      const defaultAcc = accounts.find((a) => a.isDefault)?._id || accounts[0]?._id || null;
      const res = await api.post("/finance/transactions/import/csv", {
        rows,
        accountId: defaultAcc,
        skipDuplicates: true,
      });
      setNotice(res.data.message);
      fetchTransactions();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || err.message || "CSV import failed");
    } finally {
      e.target.value = "";
    }
  };

  const uniqueCategories = Array.from(new Set(categories.map((c) => c.name)));

  return (
    <div className={s.panel}>
      <div className={s.panelHeader}>
        <h3 className={s.panelTitle}>Transactions Ledger ({pagination.total})</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: "none" }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className={`${s.btnSecondary} ${s.btnSmall}`}
            onClick={() => fileInputRef.current?.click()}
            title="CSV columns: Date (YYYY-MM-DD), Title, Type (income/expense), Amount, Category, Merchant, Notes"
          >
            <Upload size={14} /> Import CSV
          </button>
          <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={handleExportCsv}>
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className={`${s.btnPrimary} ${s.btnSmall}`} onClick={onOpenAddModal}>
            <Plus size={14} /> Add Transaction
          </button>
        </div>
      </div>

      {error && (
        <div className={s.noticeError}>
          <span>{error}</span>
          <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}
      {notice && <div className={s.noticeInfo}>{notice}</div>}

      {/* Filter Bar */}
      <div className={s.filterBar}>
        <div className={s.field}>
          <label>Search</label>
          <div style={{ position: "relative" }}>
            <input
              className={s.input}
              placeholder="Title, merchant, tag..."
              value={filters.search}
              onChange={(e) => handleFilterChange("search", e.target.value)}
            />
          </div>
        </div>
        <div className={s.field}>
          <label>Type</label>
          <select className={s.select} value={filters.type} onChange={(e) => handleFilterChange("type", e.target.value)}>
            <option value="all">All Types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>
        <div className={s.field}>
          <label>Category</label>
          <select className={s.select} value={filters.category} onChange={(e) => handleFilterChange("category", e.target.value)}>
            <option value="all">All Categories</option>
            {uniqueCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label>Account</label>
          <select className={s.select} value={filters.accountId} onChange={(e) => handleFilterChange("accountId", e.target.value)}>
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label>From</label>
          <input
            type="date"
            className={s.input}
            value={filters.startDate}
            onChange={(e) => handleFilterChange("startDate", e.target.value)}
          />
        </div>
        <div className={s.field}>
          <label>To</label>
          <input
            type="date"
            className={s.input}
            value={filters.endDate}
            onChange={(e) => handleFilterChange("endDate", e.target.value)}
          />
        </div>
      </div>

      {/* Bulk Toolbar */}
      {selectedIds.length > 0 && (
        <div className={s.noticeInfo} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <span>{selectedIds.length} selected</span>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => handleBulkAction("mark_completed")}>
              Mark Completed
            </button>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => handleBulkAction("mark_pending")}>
              Mark Pending
            </button>
            <button type="button" className={`${s.btnDanger} ${s.btnSmall}`} onClick={() => handleBulkAction("delete")}>
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className={s.emptyState}>Loading transactions...</div>
      ) : items.length === 0 ? (
        <div className={s.emptyState}>No transactions match your filters.</div>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    checked={items.length > 0 && selectedIds.length === items.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>Date</th>
                <th>Title & Merchant</th>
                <th>Category</th>
                <th>Account / Method</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t._id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(t._id)}
                      onChange={() => toggleSelect(t._id)}
                    />
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatShortDate(t.dateStr)}</td>
                  <td>
                    <strong>{t.title}</strong>
                    {t.merchant && <div style={{ fontSize: "0.75rem", color: "#555" }}>{t.merchant}</div>}
                    {t.tags?.length > 0 && (
                      <div style={{ display: "flex", gap: 4, marginTop: 2, flexWrap: "wrap" }}>
                        {t.tags.map((tag) => (
                          <span key={tag} className={s.badge} style={{ fontSize: "0.65rem" }}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <div>{t.categoryName}</div>
                    {t.subcategory && <div style={{ fontSize: "0.73rem", color: "#555" }}>{t.subcategory}</div>}
                  </td>
                  <td>
                    <div>{t.accountId?.name || "-"}</div>
                    <div style={{ fontSize: "0.72rem", color: "#555", textTransform: "uppercase" }}>
                      {t.paymentMethod}
                    </div>
                  </td>
                  <td>
                    <span className={`${s.badge} ${t.status === "cancelled" ? s.badgeDanger : ""}`}>{t.status}</span>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <strong>
                      {t.type === "income" ? "+" : "-"}
                      {formatCurrency(t.amount, currency)}
                    </strong>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "0.35rem" }}>
                      <button
                        type="button"
                        className={`${s.btnSecondary} ${s.btnSmall}`}
                        onClick={() => onEditTransaction(t)}
                        title="Edit"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        className={`${s.btnSecondary} ${s.btnSmall}`}
                        onClick={() => handleDuplicate(t._id)}
                        title="Duplicate"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        className={`${s.btnDanger} ${s.btnSmall}`}
                        onClick={() => handleDelete(t._id)}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className={s.pagination}>
        <span style={{ fontSize: "0.82rem", color: "#555", fontWeight: 700 }}>
          Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
        </span>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            type="button"
            className={`${s.btnSecondary} ${s.btnSmall}`}
            disabled={pagination.page <= 1}
            onClick={() => setFilters((p) => ({ ...p, page: p.page - 1 }))}
          >
            <ChevronLeft size={14} /> Prev
          </button>
          <button
            type="button"
            className={`${s.btnSecondary} ${s.btnSmall}`}
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => setFilters((p) => ({ ...p, page: p.page + 1 }))}
          >
            Next <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
