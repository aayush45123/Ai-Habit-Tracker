import test from "node:test";
import assert from "node:assert/strict";
import { formatCurrency, parseTransactionsCsv } from "./financeUtils.js";

test("Finance Client Utilities", async (t) => {
  await t.test("formatCurrency formats INR and USD cleanly", () => {
    assert.ok(formatCurrency(1250.5, "INR").includes("1,250.50"));
    assert.ok(formatCurrency(1250.5, "USD").includes("$1,250.50"));
  });

  await t.test("parseTransactionsCsv parses quoted CSV rows and skips invalid rows", () => {
    const csv = [
      "Date,Title,Type,Amount,Category,Merchant,Notes",
      '2026-11-01,"Coffee, Morning",expense,180.50,Food & Dining,Blue Tokai,Daily cup',
      "2026-11-02,Monthly Salary,income,85000,Salary,Acme Corp,Nov payout",
      "bad-date,Broken Row,expense,100,Other,,Should skip",
    ].join("\n");

    const rows = parseTransactionsCsv(csv);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].title, "Coffee, Morning");
    assert.equal(rows[0].amount, 180.5);
    assert.equal(rows[0].type, "expense");
    assert.equal(rows[1].type, "income");
    assert.equal(rows[1].amount, 85000);
  });
});
