import FinanceCategory from "../../models/finance/FinanceCategory.js";
import FinanceAccount from "../../models/finance/FinanceAccount.js";
import FinanceSettings from "../../models/finance/FinanceSettings.js";
import FinanceTransaction from "../../models/finance/FinanceTransaction.js";

let recurringIndexChecked = false;

/**
 * Drops the legacy compound sparse index on (userId, recurringOccurrenceKey)
 * if it exists without a partialFilterExpression, since MongoDB compound sparse
 * indexes still index docs where userId is present and recurringOccurrenceKey is null.
 */
export async function ensureRecurringPartialIndex(force = false) {
  if (recurringIndexChecked && !force) return;
  try {
    const indexes = await FinanceTransaction.collection.indexes();
    const legacyIdx = indexes.find(
      (idx) =>
        idx.key &&
        idx.key.userId === 1 &&
        idx.key.recurringOccurrenceKey === 1 &&
        !idx.partialFilterExpression
    );
    if (legacyIdx) {
      await FinanceTransaction.collection.dropIndex(legacyIdx.name);
      await FinanceTransaction.syncIndexes();
    }
    recurringIndexChecked = true;
  } catch (err) {
    console.warn("ensureRecurringPartialIndex:", err.message);
  }
}

export const DEFAULT_FINANCE_CATEGORIES = [
  { name: "Food & Dining", type: "expense", subcategories: ["Groceries", "Restaurants", "Coffee", "Delivery"] },
  { name: "Transportation", type: "expense", subcategories: ["Fuel", "Public Transit", "Ride Share", "Parking"] },
  { name: "Shopping", type: "expense", subcategories: ["Clothing", "Electronics", "Home Goods", "Personal Care"] },
  { name: "Healthcare", type: "expense", subcategories: ["Pharmacy", "Doctor", "Fitness & Wellness", "Insurance"] },
  { name: "Education", type: "expense", subcategories: ["Courses", "Books", "Software", "Certifications"] },
  { name: "Entertainment", type: "expense", subcategories: ["Streaming", "Movies", "Games", "Events"] },
  { name: "Housing", type: "expense", subcategories: ["Rent", "Mortgage", "Maintenance", "Furnishing"] },
  { name: "Utilities", type: "expense", subcategories: ["Electricity", "Internet", "Mobile", "Water & Gas"] },
  { name: "Travel", type: "expense", subcategories: ["Flights", "Hotels", "Local Transit", "Activities"] },
  { name: "Investments", type: "expense", subcategories: ["Mutual Funds", "Stocks", "Fixed Deposit", "Retirement"] },
  { name: "Salary", type: "income", subcategories: ["Base Pay", "Bonus", "Reimbursement"] },
  { name: "Freelancing", type: "income", subcategories: ["Client Project", "Consulting", "Retainer"] },
  { name: "Other Income", type: "income", subcategories: ["Dividends", "Interest", "Refund", "Gift"] },
];

/**
 * Ensures a user has default categories, a primary account, and settings initialized.
 * Idempotent and safe to call on first module load.
 */
export async function ensureUserFinanceDefaults(userId) {
  await ensureRecurringPartialIndex();
  const [catCount, accCount, existingSettings] = await Promise.all([
    FinanceCategory.countDocuments({ userId }),
    FinanceAccount.countDocuments({ userId }),
    FinanceSettings.findOne({ userId }).lean(),
  ]);

  const ops = [];

  if (catCount === 0) {
    ops.push(
      FinanceCategory.insertMany(
        DEFAULT_FINANCE_CATEGORIES.map((c) => ({
          userId,
          name: c.name,
          type: c.type,
          subcategories: c.subcategories,
          isSystem: true,
        })),
        { ordered: false }
      ).catch(() => {})
    );
  }

  if (accCount === 0) {
    ops.push(
      FinanceAccount.create({
        userId,
        name: "Primary Wallet",
        type: "checking",
        institution: "Main Account",
        balance: 0,
        currency: existingSettings?.currency || "INR",
        isDefault: true,
      }).catch(() => {})
    );
  }

  if (!existingSettings) {
    ops.push(
      FinanceSettings.create({
        userId,
        currency: "INR",
        monthlySavingsTarget: 0,
        fiscalStartDay: 1,
        budgetAlertsEnabled: true,
      }).catch(() => {})
    );
  }

  if (ops.length > 0) {
    await Promise.all(ops);
  }
}
