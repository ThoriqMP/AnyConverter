import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  AccountClassification,
  DebtBranch,
  DebtPayment,
  DebtTransaction,
  DebtVendor,
  MappingRule,
  PettyCashBalanceLog,
  PettyCashItem,
  PettyCashPdfSettings,
  PettyCashVault,
  PettyCashVaultLog,
  PettyCashVoucher,
  CashAccount,
  CashTransfer,
  CashTransaction,
  CashflowAuditLog,
  CashflowInvoice,
  CashflowInvoicePayment,
  CashflowPeriodLock,
  CashflowRecurringRule,
  CashflowReportLink,
  EmployeeLoan,
  EmployeeLoanInstallment,
  EmployeeLoanWithInstallments,
  PettyCashVoucherWithItems,
  ReimbursementItem,
  ReimbursementRequest,
  ReimbursementRequestWithItems,
  Statement,
  StatementTransaction,
  UserRole,
  Workspace,
  WorkspacePlan,
} from "@/types/database";

const LOCAL_DIR = path.join(process.cwd(), ".local-dev");
const UPLOADS_DIR = path.join(LOCAL_DIR, "uploads");
const DB_PATH = path.join(LOCAL_DIR, "db.json");

export const LOCAL_USER = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "dev@anyconverter.local",
};

const LOCAL_WORKSPACE_ID = "00000000-0000-4000-8000-000000000010";

export interface LocalManagedUser {
  user_id: string;
  email: string;
  workspace_id: string;
  workspace_name: string;
  plan: WorkspacePlan;
  role: UserRole;
  plan_activated_at: string | null;
  plan_expires_at: string | null;
}

interface LocalDatabase {
  workspace: Workspace;
  workspaces?: Workspace[];
  mapping_rules: MappingRule[];
  statements: Statement[];
  statement_transactions: StatementTransaction[];
  debt_branches: DebtBranch[];
  debt_vendors: DebtVendor[];
  debt_transactions: DebtTransaction[];
  debt_payments: DebtPayment[];
  managed_users?: LocalManagedUser[];
  petty_cash_vaults?: PettyCashVault[];
  petty_cash_vault_logs?: PettyCashVaultLog[];
  petty_cash_vouchers?: PettyCashVoucher[];
  petty_cash_items?: PettyCashItem[];
  petty_cash_balance_logs?: PettyCashBalanceLog[];
  petty_cash_pdf_settings?: PettyCashPdfSettings;
  reimbursement_requests?: ReimbursementRequest[];
  reimbursement_items?: ReimbursementItem[];
  cash_accounts?: CashAccount[];
  cash_transfers?: CashTransfer[];
  cash_transactions?: CashTransaction[];
  cashflow_invoices?: CashflowInvoice[];
  cashflow_invoice_payments?: CashflowInvoicePayment[];
  cashflow_recurring_rules?: CashflowRecurringRule[];
  cashflow_period_locks?: CashflowPeriodLock[];
  cashflow_audit_logs?: CashflowAuditLog[];
  cashflow_report_links?: CashflowReportLink[];
  employee_loans?: EmployeeLoan[];
  employee_loan_installments?: EmployeeLoanInstallment[];
}

function createInitialDb(): LocalDatabase {
  const now = new Date().toISOString();
  return {
    workspace: {
      id: LOCAL_WORKSPACE_ID,
      user_id: LOCAL_USER.id,
      name: "Local Dev Workspace",
      plan: "PRO",
      role: "ADMIN",
      plan_activated_at: now,
      plan_expires_at: null,
      created_at: now,
    },
    mapping_rules: [
      {
        id: crypto.randomUUID(),
        workspace_id: LOCAL_WORKSPACE_ID,
        keyword: "PAJAK BUNGA",
        account_classification: "Beban",
        default_note: "Pajak Bunga Bank",
        priority: 20,
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        workspace_id: LOCAL_WORKSPACE_ID,
        keyword: "BIAYA ADM",
        account_classification: "Beban",
        default_note: "Biaya Administrasi Bank",
        priority: 15,
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        workspace_id: LOCAL_WORKSPACE_ID,
        keyword: "BA JASA E-BANKING",
        account_classification: "Beban",
        default_note: "Biaya Jasa E-Banking",
        priority: 15,
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        workspace_id: LOCAL_WORKSPACE_ID,
        keyword: "TARIKAN TUNAI",
        account_classification: "Beban",
        default_note: "Tarikan Tunai",
        priority: 10,
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        workspace_id: LOCAL_WORKSPACE_ID,
        keyword: "TARIKAN ATM",
        account_classification: "Beban",
        default_note: "Tarikan ATM",
        priority: 10,
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        workspace_id: LOCAL_WORKSPACE_ID,
        keyword: "BUNGA",
        account_classification: "Pendapatan",
        default_note: "Pendapatan Bunga Bank",
        priority: 5,
        created_at: now,
      },
    ],
    statements: [],
    statement_transactions: [],
    debt_branches: [],
    debt_vendors: [],
    debt_transactions: [],
    debt_payments: [],
  };
}

function ensureLocalDirs() {
  if (!fs.existsSync(LOCAL_DIR)) {
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function readDb(): LocalDatabase {
  ensureLocalDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
  return {
    ...(parsed as LocalDatabase),
    workspaces:
      parsed.workspaces && parsed.workspaces.length > 0
        ? parsed.workspaces
        : parsed.workspace
          ? [parsed.workspace]
          : [],
    debt_branches: parsed.debt_branches ?? [],
    debt_vendors: parsed.debt_vendors ?? [],
    debt_transactions: parsed.debt_transactions ?? [],
    debt_payments: parsed.debt_payments ?? [],
    petty_cash_vaults: parsed.petty_cash_vaults ?? [],
    petty_cash_vault_logs: parsed.petty_cash_vault_logs ?? [],
    petty_cash_vouchers: parsed.petty_cash_vouchers ?? [],
    petty_cash_items: parsed.petty_cash_items ?? [],
    petty_cash_balance_logs: parsed.petty_cash_balance_logs ?? [],
    petty_cash_pdf_settings: parsed.petty_cash_pdf_settings,
  };
}

function writeDb(db: LocalDatabase) {
  ensureLocalDirs();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

function normalizeLocalWorkspace(ws: Workspace): Workspace {
  return {
    ...ws,
    logo_data_url: ws.logo_data_url ?? null,
    owner_full_name: ws.owner_full_name ?? null,
    owner_job_title: ws.owner_job_title ?? null,
    owner_phone: ws.owner_phone ?? null,
    owner_avatar_data_url: ws.owner_avatar_data_url ?? null,
    default_signature_data_url: ws.default_signature_data_url ?? null,
    plan: ws.plan ?? "PRO",
    role: ws.role ?? "ADMIN",
    plan_activated_at: ws.plan_activated_at ?? ws.created_at,
    plan_expires_at: ws.plan_expires_at ?? null,
  };
}

export function localListWorkspaces(): Workspace[] {
  const db = readDb();
  const list =
    db.workspaces && db.workspaces.length > 0 ? db.workspaces : [db.workspace];
  return list.map(normalizeLocalWorkspace);
}

export function localGetWorkspace(activeId?: string): Workspace {
  const list = localListWorkspaces();
  if (activeId) {
    const found = list.find((w) => w.id === activeId);
    if (found) return found;
  }
  return list[0];
}

export function localCreateWorkspace(input: {
  name: string;
  logo_data_url?: string | null;
}): Workspace {
  const db = readDb();
  const primary = localGetWorkspace();
  const now = new Date().toISOString();
  const created: Workspace = {
    ...primary,
    id: crypto.randomUUID(),
    name: input.name,
    logo_data_url: input.logo_data_url ?? null,
    created_at: now,
  };
  const list = localListWorkspaces();
  db.workspaces = [...list, created];
  writeDb(db);
  return normalizeLocalWorkspace(created);
}

export function localUpdateWorkspaceProfile(
  input: {
    name?: string;
    logo_data_url?: string | null;
    owner_full_name?: string | null;
    owner_job_title?: string | null;
    owner_phone?: string | null;
    owner_avatar_data_url?: string | null;
    default_signature_data_url?: string | null;
  },
  workspaceId?: string
): Workspace {
  const db = readDb();
  const list = localListWorkspaces();
  const targetId = workspaceId || db.workspace.id;
  const idx = list.findIndex((w) => w.id === targetId);
  const target = idx >= 0 ? list[idx] : list[0];

  const updated: Workspace = {
    ...target,
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.logo_data_url !== undefined
      ? { logo_data_url: input.logo_data_url }
      : {}),
    ...(input.owner_full_name !== undefined
      ? { owner_full_name: input.owner_full_name }
      : {}),
    ...(input.owner_job_title !== undefined
      ? { owner_job_title: input.owner_job_title }
      : {}),
    ...(input.owner_phone !== undefined
      ? { owner_phone: input.owner_phone }
      : {}),
    ...(input.owner_avatar_data_url !== undefined
      ? { owner_avatar_data_url: input.owner_avatar_data_url }
      : {}),
    ...(input.default_signature_data_url !== undefined
      ? { default_signature_data_url: input.default_signature_data_url }
      : {}),
  };

  if (idx >= 0) list[idx] = updated;
  db.workspaces = list;
  if (db.workspace.id === updated.id) {
    db.workspace = updated;
  }
  writeDb(db);
  return normalizeLocalWorkspace(updated);
}

export function localListManagedUsers(): LocalManagedUser[] {
  const db = readDb();
  const primary: LocalManagedUser = {
    user_id: db.workspace.user_id,
    email: LOCAL_USER.email,
    workspace_id: db.workspace.id,
    workspace_name: db.workspace.name,
    plan: db.workspace.plan ?? "PRO",
    role: db.workspace.role ?? "ADMIN",
    plan_activated_at: db.workspace.plan_activated_at ?? db.workspace.created_at,
    plan_expires_at: db.workspace.plan_expires_at ?? null,
  };
  const extras = (db.managed_users ?? []).filter(
    (u) => u.email.toLowerCase() !== LOCAL_USER.email.toLowerCase()
  );
  return [primary, ...extras];
}

export function localUpsertManagedUser(input: {
  email: string;
  workspace_name?: string;
  plan: WorkspacePlan;
  role?: UserRole;
  plan_expires_at: string | null;
}): LocalManagedUser {
  const db = readDb();
  const emailLower = input.email.trim().toLowerCase();
  const now = new Date().toISOString();

  if (emailLower === LOCAL_USER.email.toLowerCase()) {
    db.workspace = {
      ...db.workspace,
      ...(input.workspace_name ? { name: input.workspace_name } : {}),
      plan: input.plan,
      role: input.role ?? db.workspace.role ?? "ADMIN",
      plan_activated_at: input.plan === "PRO" ? now : null,
      plan_expires_at: input.plan === "PRO" ? input.plan_expires_at : null,
    };
    writeDb(db);
    return {
      user_id: db.workspace.user_id,
      email: LOCAL_USER.email,
      workspace_id: db.workspace.id,
      workspace_name: db.workspace.name,
      plan: db.workspace.plan ?? "PRO",
      role: db.workspace.role ?? "ADMIN",
      plan_activated_at: db.workspace.plan_activated_at ?? null,
      plan_expires_at: db.workspace.plan_expires_at ?? null,
    };
  }

  const list = db.managed_users ?? [];
  const idx = list.findIndex((u) => u.email.toLowerCase() === emailLower);
  const updated: LocalManagedUser =
    idx >= 0
      ? {
          ...list[idx],
          ...(input.workspace_name ? { workspace_name: input.workspace_name } : {}),
          plan: input.plan,
          role: input.role ?? list[idx].role,
          plan_activated_at: input.plan === "PRO" ? now : null,
          plan_expires_at: input.plan === "PRO" ? input.plan_expires_at : null,
        }
      : {
          user_id: crypto.randomUUID(),
          email: emailLower,
          workspace_id: crypto.randomUUID(),
          workspace_name: input.workspace_name?.trim() || `Workspace ${emailLower.split("@")[0]}`,
          plan: input.plan,
          role: input.role ?? "USER",
          plan_activated_at: input.plan === "PRO" ? now : null,
          plan_expires_at: input.plan === "PRO" ? input.plan_expires_at : null,
        };

  if (idx >= 0) list[idx] = updated;
  else list.unshift(updated);

  db.managed_users = list;
  writeDb(db);
  return updated;
}

export function localListRules(): MappingRule[] {
  const db = readDb();
  return [...db.mapping_rules].sort((a, b) => b.priority - a.priority);
}

export function localCreateRule(input: {
  keyword: string;
  account_classification: AccountClassification;
  default_note: string | null;
  priority: number;
}): MappingRule {
  const db = readDb();
  const rule: MappingRule = {
    id: crypto.randomUUID(),
    workspace_id: db.workspace.id,
    keyword: input.keyword,
    account_classification: input.account_classification,
    default_note: input.default_note,
    priority: input.priority,
    created_at: new Date().toISOString(),
  };
  db.mapping_rules.push(rule);
  writeDb(db);
  return rule;
}

export function localUpdateRule(
  id: string,
  input: {
    keyword: string;
    account_classification: AccountClassification;
    default_note: string | null;
    priority: number;
  }
): MappingRule | null {
  const db = readDb();
  const idx = db.mapping_rules.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  db.mapping_rules[idx] = {
    ...db.mapping_rules[idx],
    ...input,
  };
  writeDb(db);
  return db.mapping_rules[idx];
}

export function localDeleteRule(id: string): boolean {
  const db = readDb();
  const prevLen = db.mapping_rules.length;
  db.mapping_rules = db.mapping_rules.filter((r) => r.id !== id);
  writeDb(db);
  return db.mapping_rules.length < prevLen;
}

export function localSavePdfFile(filename: string, buffer: Uint8Array): string {
  ensureLocalDirs();
  const storedName = `${Date.now()}-${filename}`;
  const fullPath = path.join(UPLOADS_DIR, storedName);
  fs.writeFileSync(fullPath, buffer);
  return `local/${storedName}`;
}

export function localCreateStatementWithTransactions(
  statementInput: Omit<Statement, "id" | "workspace_id" | "created_at">,
  transactionsInput: Omit<
    StatementTransaction,
    "id" | "statement_id" | "created_at"
  >[]
): Statement {
  const db = readDb();
  const now = new Date().toISOString();
  const statement: Statement = {
    ...statementInput,
    id: crypto.randomUUID(),
    workspace_id: db.workspace.id,
    created_at: now,
  };

  db.statements.push(statement);
  for (const tx of transactionsInput) {
    db.statement_transactions.push({
      ...tx,
      id: crypto.randomUUID(),
      statement_id: statement.id,
      created_at: now,
    });
  }

  writeDb(db);
  return statement;
}

export function localListStatements(limit?: number): Statement[] {
  const db = readDb();
  const sorted = [...db.statements].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  return limit ? sorted.slice(0, limit) : sorted;
}

export function localGetStatement(id: string): Statement | null {
  const db = readDb();
  return db.statements.find((s) => s.id === id) ?? null;
}

export function localGetTransactions(
  statementId: string
): StatementTransaction[] {
  const db = readDb();
  return db.statement_transactions
    .filter((tx) => tx.statement_id === statementId)
    .sort((a, b) => a.row_number - b.row_number);
}

export function localUpdateTransaction(
  transactionId: string,
  patch: {
    account_classification?: AccountClassification | null;
    note?: string | null;
  }
): boolean {
  const db = readDb();
  const idx = db.statement_transactions.findIndex(
    (tx) => tx.id === transactionId
  );
  if (idx === -1) return false;
  db.statement_transactions[idx] = {
    ...db.statement_transactions[idx],
    ...(patch.account_classification !== undefined
      ? { account_classification: patch.account_classification }
      : {}),
    ...(patch.note !== undefined ? { note: patch.note } : {}),
  };
  writeDb(db);
  return true;
}

export function localApplyRuleToStatement(
  statementId: string,
  keyword: string,
  account_classification: AccountClassification,
  note: string | null
): string[] {
  const db = readDb();
  const needle = keyword.toUpperCase();
  const updatedIds: string[] = [];

  for (let i = 0; i < db.statement_transactions.length; i++) {
    const tx = db.statement_transactions[i];
    if (
      tx.statement_id === statementId &&
      tx.description.toUpperCase().includes(needle)
    ) {
      db.statement_transactions[i] = {
        ...tx,
        account_classification,
        note,
      };
      updatedIds.push(tx.id);
    }
  }

  writeDb(db);
  return updatedIds;
}

export function localDeleteStatement(statementId: string): boolean {
  const db = readDb();
  const stmt = db.statements.find((s) => s.id === statementId);
  if (!stmt) return false;

  db.statements = db.statements.filter((s) => s.id !== statementId);
  db.statement_transactions = db.statement_transactions.filter(
    (tx) => tx.statement_id !== statementId
  );
  writeDb(db);

  // Also remove local uploaded PDF if it exists
  if (stmt.storage_path.startsWith("local/")) {
    const storedName = stmt.storage_path.slice("local/".length);
    const fullPath = path.join(UPLOADS_DIR, storedName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  return true;
}

// -----------------------------------------------------------------------------
// KARTU UTANG LOCAL STORE
// -----------------------------------------------------------------------------

export function localListDebtBranches(): DebtBranch[] {
  const db = readDb();
  return [...db.debt_branches].sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );
}

export function localGetDebtBranch(branchId: string): {
  branch: DebtBranch;
  vendors: DebtVendor[];
  transactions: DebtTransaction[];
  payments: DebtPayment[];
} | null {
  const db = readDb();
  const branch = db.debt_branches.find((b) => b.id === branchId);
  if (!branch) return null;
  const vendors = db.debt_vendors
    .filter((v) => v.branch_id === branchId)
    .sort((a, b) => a.vendor_name.localeCompare(b.vendor_name));
  const transactions = db.debt_transactions.filter(
    (t) => t.branch_id === branchId
  );
  const txIds = new Set(transactions.map((t) => t.id));
  const payments = db.debt_payments.filter((p) => txIds.has(p.transaction_id));
  return { branch, vendors, transactions, payments };
}

export function localCreateDebtBranch(input: {
  name: string;
  company_name?: string | null;
  description?: string | null;
  currency?: string;
}): DebtBranch {
  const db = readDb();
  const now = new Date().toISOString();
  const branch: DebtBranch = {
    id: crypto.randomUUID(),
    workspace_id: db.workspace.id,
    name: input.name,
    company_name: input.company_name ?? null,
    description: input.description ?? null,
    currency: input.currency || "IDR",
    created_at: now,
    updated_at: now,
  };
  db.debt_branches.push(branch);
  writeDb(db);
  return branch;
}

export function localDeleteDebtBranch(branchId: string): boolean {
  const db = readDb();
  const exists = db.debt_branches.some((b) => b.id === branchId);
  if (!exists) return false;
  const txIds = new Set(
    db.debt_transactions
      .filter((t) => t.branch_id === branchId)
      .map((t) => t.id)
  );
  db.debt_branches = db.debt_branches.filter((b) => b.id !== branchId);
  db.debt_vendors = db.debt_vendors.filter((v) => v.branch_id !== branchId);
  db.debt_transactions = db.debt_transactions.filter(
    (t) => t.branch_id !== branchId
  );
  db.debt_payments = db.debt_payments.filter(
    (p) => !txIds.has(p.transaction_id)
  );
  writeDb(db);
  return true;
}

export function localCreateDebtVendor(
  input: Omit<DebtVendor, "id" | "created_at" | "updated_at">
): DebtVendor {
  const db = readDb();
  const now = new Date().toISOString();
  const vendor: DebtVendor = {
    ...input,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  };
  db.debt_vendors.push(vendor);
  writeDb(db);
  return vendor;
}

export function localUpdateDebtVendor(
  vendorId: string,
  patch: Partial<Omit<DebtVendor, "id" | "branch_id" | "created_at">>
): DebtVendor | null {
  const db = readDb();
  const idx = db.debt_vendors.findIndex((v) => v.id === vendorId);
  if (idx === -1) return null;
  const updated: DebtVendor = {
    ...db.debt_vendors[idx],
    ...patch,
    updated_at: new Date().toISOString(),
  };
  db.debt_vendors[idx] = updated;
  writeDb(db);
  return updated;
}

export function localCreateDebtTransaction(
  input: Omit<DebtTransaction, "id" | "created_at" | "updated_at">
): DebtTransaction {
  const db = readDb();
  const now = new Date().toISOString();
  const tx: DebtTransaction = {
    ...input,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  };
  db.debt_transactions.push(tx);
  writeDb(db);
  return tx;
}

export function localUpdateDebtTransaction(
  txId: string,
  patch: Partial<Omit<DebtTransaction, "id" | "branch_id" | "created_at">>
): DebtTransaction | null {
  const db = readDb();
  const idx = db.debt_transactions.findIndex((t) => t.id === txId);
  if (idx === -1) return null;
  const updated: DebtTransaction = {
    ...db.debt_transactions[idx],
    ...patch,
    updated_at: new Date().toISOString(),
  };
  db.debt_transactions[idx] = updated;
  writeDb(db);
  return updated;
}

export function localDeleteDebtTransaction(txId: string): boolean {
  const db = readDb();
  const exists = db.debt_transactions.some((t) => t.id === txId);
  if (!exists) return false;
  db.debt_transactions = db.debt_transactions.filter((t) => t.id !== txId);
  db.debt_payments = db.debt_payments.filter((p) => p.transaction_id !== txId);
  writeDb(db);
  return true;
}

export function localBulkInsertDebtData(
  branchId: string,
  vendors: Array<Omit<DebtVendor, "id" | "branch_id" | "created_at" | "updated_at">>,
  transactionsByVendorIndex: Array<{
    vendorIndex: number;
    tx: Omit<DebtTransaction, "id" | "branch_id" | "vendor_id" | "created_at" | "updated_at">;
  }>
): { vendorsInserted: number; transactionsInserted: number } {
  const db = readDb();
  const now = new Date().toISOString();
  const createdVendors: DebtVendor[] = vendors.map((v) => ({
    ...v,
    id: crypto.randomUUID(),
    branch_id: branchId,
    created_at: now,
    updated_at: now,
  }));

  const createdTxs: DebtTransaction[] = transactionsByVendorIndex
    .filter((item) => createdVendors[item.vendorIndex])
    .map((item) => ({
      ...item.tx,
      id: crypto.randomUUID(),
      branch_id: branchId,
      vendor_id: createdVendors[item.vendorIndex].id,
      created_at: now,
      updated_at: now,
    }));

  db.debt_vendors.push(...createdVendors);
  db.debt_transactions.push(...createdTxs);
  const bIdx = db.debt_branches.findIndex((b) => b.id === branchId);
  if (bIdx !== -1) {
    db.debt_branches[bIdx].updated_at = now;
  }
  writeDb(db);
  return {
    vendorsInserted: createdVendors.length,
    transactionsInserted: createdTxs.length,
  };
}

// -----------------------------------------------------------------------------
// PETTY CASH LOCAL STORE
// -----------------------------------------------------------------------------

export function localGetDefaultPdfSettings(workspaceId: string): PettyCashPdfSettings {
  return {
    id: crypto.randomUUID(),
    workspace_id: workspaceId,
    company_name: "PT. SENTOSA AIR SOLUSINDO",
    tagline: "Delivering new solutions your best liquid asset",
    logo_data_url: null,
    show_logo: true,
    address: null,
    contact_info: null,
    npwp: null,
    footer_note: "Dokumen sah jika ditandatangani oleh pembuat dan penyetuju.",
    show_footer: true,
    paper_size: "A4",
    orientation: "PORTRAIT",
    style_preset: "INK_FRIENDLY",
    show_budget_code: true,
    show_classification: true,
    min_voucher_rows: 6,
    created_by_label: "Dibuat oleh",
    approved_by_label: "Disetujui oleh",
    updated_at: new Date().toISOString(),
  };
}

export function localListPettyCashVaults(): PettyCashVault[] {
  const db = readDb();
  return [...(db.petty_cash_vaults ?? [])].sort((a, b) =>
    a.created_at.localeCompare(b.created_at)
  );
}

export function localCreatePettyCashVault(input: {
  name: string;
  description?: string | null;
  opening_balance: string;
  currency?: string;
}): PettyCashVault {
  const db = readDb();
  const now = new Date().toISOString();
  const vault: PettyCashVault = {
    id: crypto.randomUUID(),
    workspace_id: db.workspace.id,
    name: input.name,
    description: input.description ?? null,
    opening_balance: input.opening_balance,
    currency: input.currency || "IDR",
    created_at: now,
    updated_at: now,
  };
  db.petty_cash_vaults = [...(db.petty_cash_vaults ?? []), vault];
  writeDb(db);
  return vault;
}

export function localUpdatePettyCashVault(input: {
  vault_id: string;
  name: string;
  description?: string | null;
}): PettyCashVault | null {
  const db = readDb();
  const vaults = db.petty_cash_vaults ?? [];
  const idx = vaults.findIndex((v) => v.id === input.vault_id);
  if (idx === -1) return null;
  vaults[idx] = {
    ...vaults[idx],
    name: input.name,
    description:
      input.description !== undefined ? input.description : vaults[idx].description,
    updated_at: new Date().toISOString(),
  };
  db.petty_cash_vaults = vaults;
  writeDb(db);
  return vaults[idx];
}

export function localListPettyCashVaultLogs(
  vaultId: string
): PettyCashVaultLog[] {
  const db = readDb();
  return [...(db.petty_cash_vault_logs ?? [])]
    .filter((l) => l.vault_id === vaultId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function localUpdatePettyCashVaultBalance(input: {
  vaultId: string;
  newBalance: string;
  reason: string;
  userId: string;
  userEmail: string | undefined;
}): { vault: PettyCashVault; log: PettyCashVaultLog } {
  const db = readDb();
  const vaults = db.petty_cash_vaults ?? [];
  const idx = vaults.findIndex((v) => v.id === input.vaultId);
  if (idx === -1) throw new Error("Brankas tidak ditemukan.");

  const now = new Date().toISOString();
  const prevBalance = vaults[idx].opening_balance;
  const updatedVault: PettyCashVault = {
    ...vaults[idx],
    opening_balance: input.newBalance,
    updated_at: now,
  };
  vaults[idx] = updatedVault;

  const log: PettyCashVaultLog = {
    id: crypto.randomUUID(),
    workspace_id: db.workspace.id,
    vault_id: input.vaultId,
    user_id: input.userId,
    user_email: input.userEmail ?? null,
    previous_balance: prevBalance,
    new_balance: input.newBalance,
    reason: input.reason,
    created_at: now,
  };

  db.petty_cash_vaults = vaults;
  db.petty_cash_vault_logs = [log, ...(db.petty_cash_vault_logs ?? [])];
  writeDb(db);
  return { vault: updatedVault, log };
}

export function localListPettyCashVouchers(
  vaultId: string
): PettyCashVoucherWithItems[] {
  const db = readDb();
  const itemsByVoucher = new Map<string, PettyCashItem[]>();
  for (const item of db.petty_cash_items ?? []) {
    const arr = itemsByVoucher.get(item.voucher_id) ?? [];
    arr.push(item);
    itemsByVoucher.set(item.voucher_id, arr);
  }
  return (db.petty_cash_vouchers ?? [])
    .filter((v) => v.vault_id === vaultId)
    .sort(
      (a, b) =>
        a.voucher_date.localeCompare(b.voucher_date) ||
        a.created_at.localeCompare(b.created_at)
    )
    .map((v) => ({
      ...v,
      items: (itemsByVoucher.get(v.id) ?? []).sort(
        (a, b) => a.row_number - b.row_number
      ),
    }));
}

export function localUpsertPettyCashVoucher(
  voucherId: string | null,
  input: Omit<
    PettyCashVoucher,
    "id" | "workspace_id" | "created_at" | "updated_at"
  >,
  items: Array<{ description: string; amount: string }>
): PettyCashVoucherWithItems {
  const db = readDb();
  const now = new Date().toISOString();
  const vouchers = db.petty_cash_vouchers ?? [];
  let savedVoucher: PettyCashVoucher;

  if (voucherId) {
    const idx = vouchers.findIndex((v) => v.id === voucherId);
    if (idx === -1) throw new Error("Voucher tidak ditemukan.");
    savedVoucher = {
      ...vouchers[idx],
      ...input,
      updated_at: now,
    };
    vouchers[idx] = savedVoucher;
  } else {
    savedVoucher = {
      ...input,
      id: crypto.randomUUID(),
      workspace_id: db.workspace.id,
      created_at: now,
      updated_at: now,
    };
    vouchers.push(savedVoucher);
  }

  const remainingItems = (db.petty_cash_items ?? []).filter(
    (it) => it.voucher_id !== savedVoucher.id
  );
  const newItems: PettyCashItem[] = items.map((it, idx) => ({
    id: crypto.randomUUID(),
    voucher_id: savedVoucher.id,
    row_number: idx + 1,
    description: it.description,
    amount: it.amount,
    created_at: now,
  }));

  db.petty_cash_vouchers = vouchers;
  db.petty_cash_items = [...remainingItems, ...newItems];
  writeDb(db);
  return { ...savedVoucher, items: newItems };
}

export function localDeletePettyCashVoucher(voucherId: string): boolean {
  const db = readDb();
  const before = (db.petty_cash_vouchers ?? []).length;
  db.petty_cash_vouchers = (db.petty_cash_vouchers ?? []).filter(
    (v) => v.id !== voucherId
  );
  if (db.petty_cash_vouchers.length === before) return false;
  db.petty_cash_items = (db.petty_cash_items ?? []).filter(
    (it) => it.voucher_id !== voucherId
  );
  writeDb(db);
  return true;
}

export function localGetPettyCashVoucherByToken(token: string): {
  voucher: PettyCashVoucherWithItems;
  vault: PettyCashVault;
  companyName: string;
  companyLogo: string | null;
} | null {
  const db = readDb();
  const voucher = (db.petty_cash_vouchers ?? []).find(
    (v) => v.sign_token === token
  );
  if (!voucher) return null;
  const vault = (db.petty_cash_vaults ?? []).find(
    (vt) => vt.id === voucher.vault_id
  );
  if (!vault) return null;
  const items = (db.petty_cash_items ?? [])
    .filter((it) => it.voucher_id === voucher.id)
    .sort((a, b) => a.row_number - b.row_number);
  const settings = db.petty_cash_pdf_settings;
  return {
    voucher: { ...voucher, items },
    vault,
    companyName: settings?.company_name || db.workspace.name,
    companyLogo: settings?.logo_data_url ?? db.workspace.logo_data_url ?? null,
  };
}

export function localSignPettyCashVoucherByToken(input: {
  token: string;
  approverName: string;
  signatureDataUrl: string;
}): PettyCashVoucherWithItems | null {
  const db = readDb();
  const vouchers = db.petty_cash_vouchers ?? [];
  const idx = vouchers.findIndex((v) => v.sign_token === input.token);
  if (idx === -1) return null;
  const now = new Date().toISOString();
  vouchers[idx] = {
    ...vouchers[idx],
    approved_by_name: input.approverName,
    approver_signature_data_url: input.signatureDataUrl,
    approver_signed_at: now,
    status: "APPROVED",
    updated_at: now,
  };
  db.petty_cash_vouchers = vouchers;
  writeDb(db);
  const items = (db.petty_cash_items ?? [])
    .filter((it) => it.voucher_id === vouchers[idx].id)
    .sort((a, b) => a.row_number - b.row_number);
  return { ...vouchers[idx], items };
}

export function localGetPettyCashPdfSettings(): PettyCashPdfSettings {
  const db = readDb();
  if (db.petty_cash_pdf_settings) return db.petty_cash_pdf_settings;
  const def = localGetDefaultPdfSettings(db.workspace.id);
  db.petty_cash_pdf_settings = def;
  writeDb(db);
  return def;
}

export function localSavePettyCashPdfSettings(
  patch: Omit<PettyCashPdfSettings, "id" | "workspace_id" | "updated_at">
): PettyCashPdfSettings {
  const db = readDb();
  const current = db.petty_cash_pdf_settings ?? localGetDefaultPdfSettings(db.workspace.id);
  const updated: PettyCashPdfSettings = {
    ...current,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  db.petty_cash_pdf_settings = updated;
  writeDb(db);
  return updated;
}

// =============================================================================
// Pengajuan Dana & Reimbursement (Local Dev)
// =============================================================================

export interface LocalReimbursementInput {
  id?: string | null;
  request_no: string;
  request_type: ReimbursementRequest["request_type"];
  request_date: string;
  requester_name: string;
  requester_division: string | null;
  title: string;
  category: string | null;
  payment_method: string | null;
  bank_account_info: string | null;
  notes: string | null;
  status: ReimbursementRequest["status"];
  attachments: string[];
  creator_signature_data_url: string | null;
  items: { description: string; amount: string; notes: string | null }[];
}

function attachReimbursementItems(
  db: LocalDatabase,
  req: ReimbursementRequest
): ReimbursementRequestWithItems {
  const items = (db.reimbursement_items ?? [])
    .filter((it) => it.request_id === req.id)
    .sort((a, b) => a.row_number - b.row_number);
  return { ...req, items };
}

export function localListReimbursements(): ReimbursementRequestWithItems[] {
  const db = readDb();
  return (db.reimbursement_requests ?? [])
    .filter((r) => r.workspace_id === db.workspace.id)
    .sort((a, b) =>
      a.request_date === b.request_date
        ? b.created_at.localeCompare(a.created_at)
        : b.request_date.localeCompare(a.request_date)
    )
    .map((r) => attachReimbursementItems(db, r));
}

export function localUpsertReimbursement(
  input: LocalReimbursementInput
): ReimbursementRequestWithItems {
  const db = readDb();
  const now = new Date().toISOString();
  const requests = db.reimbursement_requests ?? [];
  const total = input.items
    .reduce((acc, it) => acc + Number(it.amount || 0), 0)
    .toFixed(2);

  let target: ReimbursementRequest;
  const idx = input.id ? requests.findIndex((r) => r.id === input.id) : -1;

  if (idx >= 0) {
    target = {
      ...requests[idx],
      request_no: input.request_no,
      request_type: input.request_type,
      request_date: input.request_date,
      requester_name: input.requester_name,
      requester_division: input.requester_division,
      title: input.title,
      category: input.category,
      payment_method: input.payment_method,
      bank_account_info: input.bank_account_info,
      notes: input.notes,
      status: input.status,
      attachments: input.attachments,
      creator_signature_data_url: input.creator_signature_data_url,
      total_amount: total,
      sign_token:
        requests[idx].sign_token ?? crypto.randomBytes(20).toString("hex"),
      updated_at: now,
    };
    requests[idx] = target;
  } else {
    target = {
      id: crypto.randomUUID(),
      workspace_id: db.workspace.id,
      request_no: input.request_no,
      request_type: input.request_type,
      request_date: input.request_date,
      requester_name: input.requester_name,
      requester_division: input.requester_division,
      title: input.title,
      category: input.category,
      payment_method: input.payment_method,
      bank_account_info: input.bank_account_info,
      total_amount: total,
      status: input.status,
      notes: input.notes,
      attachments: input.attachments,
      creator_signature_data_url: input.creator_signature_data_url,
      approver_name: null,
      approver_signature_data_url: null,
      approver_signed_at: null,
      sign_token: crypto.randomBytes(20).toString("hex"),
      created_at: now,
      updated_at: now,
    };
    requests.push(target);
  }

  db.reimbursement_requests = requests;
  db.reimbursement_items = [
    ...(db.reimbursement_items ?? []).filter((it) => it.request_id !== target.id),
    ...input.items.map((it, i) => ({
      id: crypto.randomUUID(),
      request_id: target.id,
      row_number: i + 1,
      description: it.description,
      amount: Number(it.amount || 0).toFixed(2),
      notes: it.notes,
    })),
  ];
  writeDb(db);
  return attachReimbursementItems(db, target);
}

export function localUpdateReimbursementStatus(
  id: string,
  status: ReimbursementRequest["status"]
): ReimbursementRequestWithItems | null {
  const db = readDb();
  const requests = db.reimbursement_requests ?? [];
  const idx = requests.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  requests[idx] = { ...requests[idx], status, updated_at: new Date().toISOString() };
  db.reimbursement_requests = requests;
  writeDb(db);
  return attachReimbursementItems(db, requests[idx]);
}

export function localDeleteReimbursement(id: string) {
  const db = readDb();
  db.reimbursement_requests = (db.reimbursement_requests ?? []).filter(
    (r) => r.id !== id
  );
  db.reimbursement_items = (db.reimbursement_items ?? []).filter(
    (it) => it.request_id !== id
  );
  writeDb(db);
}

export function localGetReimbursementByToken(token: string): {
  request: ReimbursementRequestWithItems;
  companyName: string;
  companyLogo: string | null;
} | null {
  const db = readDb();
  const req = (db.reimbursement_requests ?? []).find(
    (r) => r.sign_token === token
  );
  if (!req) return null;
  const settings = db.petty_cash_pdf_settings;
  return {
    request: attachReimbursementItems(db, req),
    companyName: settings?.company_name || db.workspace.name,
    companyLogo: settings?.logo_data_url ?? db.workspace.logo_data_url ?? null,
  };
}

export function localSignReimbursementByToken(input: {
  token: string;
  approverName: string;
  signatureDataUrl: string;
  decision: "APPROVED" | "REJECTED";
}): ReimbursementRequestWithItems | null {
  const db = readDb();
  const requests = db.reimbursement_requests ?? [];
  const idx = requests.findIndex((r) => r.sign_token === input.token);
  if (idx === -1) return null;
  const now = new Date().toISOString();
  requests[idx] = {
    ...requests[idx],
    approver_name: input.approverName,
    approver_signature_data_url: input.signatureDataUrl,
    approver_signed_at: now,
    status: input.decision,
    updated_at: now,
  };
  db.reimbursement_requests = requests;
  writeDb(db);
  return attachReimbursementItems(db, requests[idx]);
}

// =============================================================================
// Cash Flow & Petty Cash Terpadu (Local Dev)
// =============================================================================

export interface LocalCashflowBundle {
  accounts: CashAccount[];
  transfers: CashTransfer[];
  transactions: CashTransaction[];
  invoices: CashflowInvoice[];
  invoicePayments: CashflowInvoicePayment[];
  recurringRules: CashflowRecurringRule[];
  periodLocks: CashflowPeriodLock[];
  auditLogs: CashflowAuditLog[];
}

export function localGetCashflowBundle(workspaceId?: string): LocalCashflowBundle {
  const db = readDb();
  const wsId = workspaceId || db.workspace.id;
  return {
    accounts: (db.cash_accounts ?? []).filter((a) => a.workspace_id === wsId),
    transfers: (db.cash_transfers ?? [])
      .filter((t) => t.workspace_id === wsId)
      .sort((a, b) => b.transfer_date.localeCompare(a.transfer_date)),
    transactions: (db.cash_transactions ?? [])
      .filter((t) => t.workspace_id === wsId)
      .sort((a, b) =>
        a.tx_date === b.tx_date
          ? b.created_at.localeCompare(a.created_at)
          : b.tx_date.localeCompare(a.tx_date)
      ),
    invoices: (db.cashflow_invoices ?? [])
      .filter((i) => i.workspace_id === wsId)
      .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    invoicePayments: (db.cashflow_invoice_payments ?? []).filter(
      (p) => p.workspace_id === wsId
    ),
    recurringRules: (db.cashflow_recurring_rules ?? [])
      .filter((r) => r.workspace_id === wsId)
      .sort((a, b) => a.next_run_date.localeCompare(b.next_run_date)),
    periodLocks: (db.cashflow_period_locks ?? [])
      .filter((l) => l.workspace_id === wsId)
      .sort((a, b) =>
        a.period_year === b.period_year
          ? b.period_month - a.period_month
          : b.period_year - a.period_year
      ),
    auditLogs: (db.cashflow_audit_logs ?? [])
      .filter((l) => l.workspace_id === wsId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 150),
  };
}

export function localAppendCashflowAuditLog(input: {
  workspace_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_email: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): CashflowAuditLog {
  const db = readDb();
  const log: CashflowAuditLog = {
    id: crypto.randomUUID(),
    workspace_id: input.workspace_id,
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    action: input.action,
    actor_email: input.actor_email,
    summary: input.summary,
    metadata: input.metadata ?? {},
    created_at: new Date().toISOString(),
  };
  db.cashflow_audit_logs = [log, ...(db.cashflow_audit_logs ?? [])].slice(0, 500);
  writeDb(db);
  return log;
}

export function localUpsertCashAccount(
  input: Omit<CashAccount, "id" | "created_at" | "updated_at"> & { id?: string | null }
): CashAccount {
  const db = readDb();
  const now = new Date().toISOString();
  const list = db.cash_accounts ?? [];
  const idx = input.id ? list.findIndex((a) => a.id === input.id) : -1;
  let saved: CashAccount;
  if (idx >= 0) {
    saved = { ...list[idx], ...input, id: list[idx].id, updated_at: now };
    list[idx] = saved;
  } else {
    saved = {
      ...input,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    list.push(saved);
  }
  db.cash_accounts = list;
  writeDb(db);
  return saved;
}

export function localCreateCashTransfer(
  input: Omit<CashTransfer, "id" | "created_at">
): CashTransfer {
  const db = readDb();
  const item: CashTransfer = {
    ...input,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  db.cash_transfers = [item, ...(db.cash_transfers ?? [])];
  writeDb(db);
  return item;
}

export function localDeleteCashTransfer(id: string) {
  const db = readDb();
  db.cash_transfers = (db.cash_transfers ?? []).filter((t) => t.id !== id);
  writeDb(db);
}

export function localUpsertCashTransaction(
  input: Omit<CashTransaction, "id" | "created_at" | "updated_at"> & {
    id?: string | null;
  }
): CashTransaction {
  const db = readDb();
  const now = new Date().toISOString();
  const list = db.cash_transactions ?? [];
  const idx = input.id ? list.findIndex((t) => t.id === input.id) : -1;
  let saved: CashTransaction;
  if (idx >= 0) {
    saved = { ...list[idx], ...input, id: list[idx].id, updated_at: now };
    list[idx] = saved;
  } else {
    saved = {
      ...input,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    list.push(saved);
  }
  db.cash_transactions = list;
  writeDb(db);
  return saved;
}

export function localDeleteCashTransaction(id: string) {
  const db = readDb();
  db.cash_transactions = (db.cash_transactions ?? []).filter((t) => t.id !== id);
  writeDb(db);
}

export function localUpsertCashflowInvoice(
  input: Omit<CashflowInvoice, "id" | "created_at" | "updated_at"> & {
    id?: string | null;
  }
): CashflowInvoice {
  const db = readDb();
  const now = new Date().toISOString();
  const list = db.cashflow_invoices ?? [];
  const idx = input.id ? list.findIndex((i) => i.id === input.id) : -1;
  let saved: CashflowInvoice;
  if (idx >= 0) {
    saved = { ...list[idx], ...input, id: list[idx].id, updated_at: now };
    list[idx] = saved;
  } else {
    saved = {
      ...input,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    list.push(saved);
  }
  db.cashflow_invoices = list;
  writeDb(db);
  return saved;
}

export function localRecordCashflowInvoicePayment(
  input: Omit<CashflowInvoicePayment, "id" | "created_at">,
  updatedInvoiceFields: Pick<
    CashflowInvoice,
    "paid_amount" | "outstanding_balance" | "status"
  >
): CashflowInvoicePayment {
  const db = readDb();
  const payment: CashflowInvoicePayment = {
    ...input,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  db.cashflow_invoice_payments = [payment, ...(db.cashflow_invoice_payments ?? [])];
  db.cashflow_invoices = (db.cashflow_invoices ?? []).map((inv) =>
    inv.id === input.invoice_id
      ? {
          ...inv,
          ...updatedInvoiceFields,
          updated_at: new Date().toISOString(),
        }
      : inv
  );
  writeDb(db);
  return payment;
}

export function localDeleteCashflowInvoice(id: string) {
  const db = readDb();
  db.cashflow_invoices = (db.cashflow_invoices ?? []).filter((i) => i.id !== id);
  db.cashflow_invoice_payments = (db.cashflow_invoice_payments ?? []).filter(
    (p) => p.invoice_id !== id
  );
  writeDb(db);
}

export function localUpsertRecurringRule(
  input: Omit<CashflowRecurringRule, "id" | "created_at" | "updated_at"> & {
    id?: string | null;
  }
): CashflowRecurringRule {
  const db = readDb();
  const now = new Date().toISOString();
  const list = db.cashflow_recurring_rules ?? [];
  const idx = input.id ? list.findIndex((r) => r.id === input.id) : -1;
  let saved: CashflowRecurringRule;
  if (idx >= 0) {
    saved = { ...list[idx], ...input, id: list[idx].id, updated_at: now };
    list[idx] = saved;
  } else {
    saved = {
      ...input,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    list.push(saved);
  }
  db.cashflow_recurring_rules = list;
  writeDb(db);
  return saved;
}

export function localDeleteRecurringRule(id: string) {
  const db = readDb();
  db.cashflow_recurring_rules = (db.cashflow_recurring_rules ?? []).filter(
    (r) => r.id !== id
  );
  writeDb(db);
}

export function localTogglePeriodLock(input: {
  workspace_id: string;
  period_year: number;
  period_month: number;
  lock: boolean;
  reason: string;
  actor_email: string | null;
}): CashflowPeriodLock | null {
  const db = readDb();
  const locks = db.cashflow_period_locks ?? [];
  const existingIdx = locks.findIndex(
    (l) =>
      l.workspace_id === input.workspace_id &&
      l.period_year === input.period_year &&
      l.period_month === input.period_month
  );
  if (!input.lock) {
    if (existingIdx >= 0) {
      locks.splice(existingIdx, 1);
      db.cashflow_period_locks = locks;
      writeDb(db);
    }
    return null;
  }
  const lockRow: CashflowPeriodLock = {
    id: existingIdx >= 0 ? locks[existingIdx].id : crypto.randomUUID(),
    workspace_id: input.workspace_id,
    period_year: input.period_year,
    period_month: input.period_month,
    reason: input.reason,
    locked_by_email: input.actor_email,
    locked_at: new Date().toISOString(),
  };
  if (existingIdx >= 0) locks[existingIdx] = lockRow;
  else locks.push(lockRow);
  db.cashflow_period_locks = locks;
  writeDb(db);
  return lockRow;
}

export function localListCashflowReportLinks(
  workspaceId?: string
): CashflowReportLink[] {
  const db = readDb();
  const wsId = workspaceId || db.workspace.id;
  return (db.cashflow_report_links ?? [])
    .filter((l) => l.workspace_id === wsId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function localCreateCashflowReportLink(
  input: Omit<CashflowReportLink, "id" | "created_at">
): CashflowReportLink {
  const db = readDb();
  const row: CashflowReportLink = {
    ...input,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  db.cashflow_report_links = [row, ...(db.cashflow_report_links ?? [])];
  writeDb(db);
  return row;
}

export function localDeleteCashflowReportLink(id: string) {
  const db = readDb();
  db.cashflow_report_links = (db.cashflow_report_links ?? []).filter(
    (l) => l.id !== id
  );
  writeDb(db);
}

export function localGetCashflowReportLinkByToken(shareToken: string): {
  link: CashflowReportLink;
  companyName: string;
  companyLogo: string | null;
} | null {
  const db = readDb();
  const link = (db.cashflow_report_links ?? []).find(
    (l) => l.share_token === shareToken
  );
  if (!link) return null;
  const ws = (db.workspaces ?? []).find((w) => w.id === link.workspace_id) ?? db.workspace;
  return {
    link,
    companyName: ws.name,
    companyLogo: ws.logo_data_url ?? null,
  };
}

// =============================================================================
// Pinjaman Karyawan / Kasbon (Local Dev)
// =============================================================================

export function localListEmployeeLoans(
  workspaceId?: string
): EmployeeLoanWithInstallments[] {
  const db = readDb();
  const wsId = workspaceId || db.workspace.id;
  const insts = db.employee_loan_installments ?? [];
  return (db.employee_loans ?? [])
    .filter((l) => l.workspace_id === wsId)
    .sort((a, b) => b.loan_date.localeCompare(a.loan_date))
    .map((l) => ({
      ...l,
      installments: insts
        .filter((i) => i.loan_id === l.id)
        .sort((a, b) => a.installment_no - b.installment_no),
    }));
}

export function localCreateEmployeeLoan(
  loanInput: Omit<EmployeeLoan, "id" | "created_at" | "updated_at">,
  installmentsInput: Array<Omit<EmployeeLoanInstallment, "id" | "loan_id">>
): EmployeeLoanWithInstallments {
  const db = readDb();
  const now = new Date().toISOString();
  const loan: EmployeeLoan = {
    ...loanInput,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  };
  const installments: EmployeeLoanInstallment[] = installmentsInput.map((it) => ({
    ...it,
    id: crypto.randomUUID(),
    loan_id: loan.id,
  }));
  db.employee_loans = [loan, ...(db.employee_loans ?? [])];
  db.employee_loan_installments = [
    ...(db.employee_loan_installments ?? []),
    ...installments,
  ];
  writeDb(db);
  return { ...loan, installments };
}

export function localUpdateEmployeeLoanAndInstallment(params: {
  loanId: string;
  loanPatch: Partial<EmployeeLoan>;
  installmentId: string;
  installmentPatch: Partial<EmployeeLoanInstallment>;
}): EmployeeLoanWithInstallments | null {
  const db = readDb();
  const now = new Date().toISOString();
  const loans = db.employee_loans ?? [];
  const lIdx = loans.findIndex((l) => l.id === params.loanId);
  if (lIdx === -1) return null;
  loans[lIdx] = { ...loans[lIdx], ...params.loanPatch, updated_at: now };

  const insts = db.employee_loan_installments ?? [];
  const iIdx = insts.findIndex((i) => i.id === params.installmentId);
  if (iIdx >= 0) {
    insts[iIdx] = { ...insts[iIdx], ...params.installmentPatch };
  }
  db.employee_loans = loans;
  db.employee_loan_installments = insts;
  writeDb(db);
  return {
    ...loans[lIdx],
    installments: insts
      .filter((i) => i.loan_id === params.loanId)
      .sort((a, b) => a.installment_no - b.installment_no),
  };
}

export function localDeleteEmployeeLoan(loanId: string) {
  const db = readDb();
  const loan = (db.employee_loans ?? []).find((l) => l.id === loanId);
  const instTxIds = new Set(
    (db.employee_loan_installments ?? [])
      .filter((i) => i.loan_id === loanId && i.cash_transaction_id)
      .map((i) => i.cash_transaction_id!)
  );
  if (loan?.cash_transaction_id) instTxIds.add(loan.cash_transaction_id);

  db.employee_loans = (db.employee_loans ?? []).filter((l) => l.id !== loanId);
  db.employee_loan_installments = (db.employee_loan_installments ?? []).filter(
    (i) => i.loan_id !== loanId
  );
  if (instTxIds.size > 0) {
    db.cash_transactions = (db.cash_transactions ?? []).filter(
      (t) => !instTxIds.has(t.id)
    );
  }
  writeDb(db);
}
