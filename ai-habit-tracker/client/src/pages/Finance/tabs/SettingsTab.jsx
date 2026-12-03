import React, { useState, useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import api from "../../../utils/api";
import { formatCurrency } from "../financeUtils";
import s from "../FinancePage.module.css";

export default function SettingsTab({
  currency,
  accounts,
  categories,
  onSettingsChanged,
  onDataChanged,
}) {
  const [settings, setSettings] = useState({
    currency: currency || "INR",
    monthlySavingsTarget: 0,
    fiscalStartDay: 1,
    budgetAlertsEnabled: true,
  });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [accForm, setAccForm] = useState({ name: "", type: "checking", institution: "", balance: "0" });
  const [catForm, setCatForm] = useState({ name: "", type: "expense", subcategories: "" });

  useEffect(() => {
    api
      .get("/finance/settings")
      .then((res) => {
        if (res.data.settings) setSettings(res.data.settings);
      })
      .catch(() => {});
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await api.put("/finance/settings", {
        currency: settings.currency,
        monthlySavingsTarget: Number(settings.monthlySavingsTarget || 0),
        fiscalStartDay: Number(settings.fiscalStartDay || 1),
        budgetAlertsEnabled: !!settings.budgetAlertsEnabled,
      });
      setNotice("Financial settings saved.");
      onSettingsChanged?.(settings.currency);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save settings");
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await api.post("/finance/accounts", {
        ...accForm,
        balance: Number(accForm.balance || 0),
        currency: settings.currency,
      });
      setAccForm({ name: "", type: "checking", institution: "", balance: "0" });
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create account");
    }
  };

  const handleArchiveAccount = async (id) => {
    if (!window.confirm("Archive this account?")) return;
    try {
      await api.delete(`/finance/accounts/${id}`);
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to archive account");
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      setError("");
      const subs = catForm.subcategories
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      await api.post("/finance/categories", {
        name: catForm.name,
        type: catForm.type,
        subcategories: subs,
      });
      setCatForm({ name: "", type: "expense", subcategories: "" });
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create category");
    }
  };

  const handleDeleteCategory = async (id) => {
    if (!window.confirm("Delete this category?")) return;
    try {
      await api.delete(`/finance/categories/${id}`);
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete category");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {error && <div className={s.noticeError}>{error}</div>}
      {notice && <div className={s.noticeInfo}>{notice}</div>}

      {/* General Preferences */}
      <form onSubmit={handleSaveSettings} className={s.panel}>
        <div className={s.panelHeader}>
          <h3 className={s.panelTitle}>Preferences & Currency</h3>
          <button type="submit" className={`${s.btnPrimary} ${s.btnSmall}`}>
            Save Preferences
          </button>
        </div>
        <div className={s.formGrid}>
          <div className={s.field}>
            <label>Display Currency</label>
            <select
              className={s.select}
              value={settings.currency}
              onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
            >
              <option value="INR">INR (Indian Rupee)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="GBP">GBP (British Pound)</option>
            </select>
          </div>
          <div className={s.field}>
            <label>Monthly Savings Target ({settings.currency})</label>
            <input
              type="number"
              min="0"
              className={s.input}
              value={settings.monthlySavingsTarget}
              onChange={(e) => setSettings({ ...settings, monthlySavingsTarget: e.target.value })}
            />
          </div>
        </div>
      </form>

      {/* Accounts & Wallets */}
      <div className={s.panel}>
        <div className={s.panelHeader}>
          <h3 className={s.panelTitle}>Accounts & Wallets ({accounts.length})</h3>
        </div>
        <form onSubmit={handleCreateAccount} className={s.filterBar}>
          <div className={s.field}>
            <label>Account Name</label>
            <input
              className={s.input}
              required
              placeholder="e.g. Savings Bank"
              value={accForm.name}
              onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
            />
          </div>
          <div className={s.field}>
            <label>Type</label>
            <select className={s.select} value={accForm.type} onChange={(e) => setAccForm({ ...accForm, type: e.target.value })}>
              <option value="checking">Checking</option>
              <option value="savings">Savings</option>
              <option value="wallet">Digital Wallet / UPI</option>
              <option value="cash">Cash</option>
              <option value="credit">Credit Card</option>
              <option value="investment">Investment</option>
            </select>
          </div>
          <div className={s.field}>
            <label>Opening Balance</label>
            <input
              type="number"
              step="0.01"
              className={s.input}
              value={accForm.balance}
              onChange={(e) => setAccForm({ ...accForm, balance: e.target.value })}
            />
          </div>
          <button type="submit" className={s.btnPrimary}>
            <Plus size={14} /> Add Account
          </button>
        </form>

        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Balance</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a._id}>
                  <td><strong>{a.name}</strong></td>
                  <td style={{ textTransform: "uppercase", fontSize: "0.75rem" }}>{a.type}</td>
                  <td><strong>{formatCurrency(a.balance, currency)}</strong></td>
                  <td>
                    <button type="button" className={`${s.btnDanger} ${s.btnSmall}`} onClick={() => handleArchiveAccount(a._id)}>
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Categories & Subcategories */}
      <div className={s.panel}>
        <div className={s.panelHeader}>
          <h3 className={s.panelTitle}>Custom Categories ({categories.length})</h3>
        </div>
        <form onSubmit={handleCreateCategory} className={s.filterBar}>
          <div className={s.field}>
            <label>Category Name</label>
            <input
              className={s.input}
              required
              placeholder="e.g. Pets & Hobbies"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            />
          </div>
          <div className={s.field}>
            <label>Type</label>
            <select className={s.select} value={catForm.type} onChange={(e) => setCatForm({ ...catForm, type: e.target.value })}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div className={s.field}>
            <label>Subcategories (comma-separated)</label>
            <input
              className={s.input}
              placeholder="e.g. Vet, Food, Gear"
              value={catForm.subcategories}
              onChange={(e) => setCatForm({ ...catForm, subcategories: e.target.value })}
            />
          </div>
          <button type="submit" className={s.btnPrimary}>
            <Plus size={14} /> Add Category
          </button>
        </form>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.75rem" }}>
          {categories.map((c) => (
            <div key={c._id} style={{ border: "2px solid #000", padding: "0.7rem 0.85rem", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
              <div>
                <strong>{c.name}</strong>{" "}
                <span className={`${s.badge} ${c.type === "income" ? s.badgeDark : ""}`}>{c.type}</span>
                {c.subcategories?.length > 0 && (
                  <div style={{ fontSize: "0.74rem", color: "#555", marginTop: 4 }}>
                    {c.subcategories.join(" · ")}
                  </div>
                )}
              </div>
              {!c.isSystem && (
                <button type="button" className={`${s.btnDanger} ${s.btnSmall}`} onClick={() => handleDeleteCategory(c._id)}>
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
