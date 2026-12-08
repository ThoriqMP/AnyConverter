export const ACCOUNT_CLASSIFICATIONS = [
  "Piutang",
  "Persediaan",
  "Aset Tetap",
  "Utang",
  "Modal",
  "Pendapatan",
  "Beban",
] as const;

export type AccountClassification = (typeof ACCOUNT_CLASSIFICATIONS)[number];

export type WorkspacePlan = "FREE" | "PRO";

export type UserRole = "USER" | "ADMIN";

export interface Workspace {
  id: string;
  user_id: string;
  name: string;
  logo_data_url?: string | null;
  owner_full_name?: string | null;
  owner_job_title?: string | null;
  owner_phone?: string | null;
  owner_avatar_data_url?: string | null;
  default_signature_data_url?: string | null;
  plan?: WorkspacePlan;
  role?: UserRole;
  plan_activated_at?: string | null;
  plan_expires_at?: string | null;
  created_at: string;
}

export interface MappingRule {
  id: string;
  workspace_id: string;
  keyword: string;
  account_classification: AccountClassification;
  default_note: string | null;
  priority: number;
  created_at: string;
}

export interface Statement {
  id: string;
  workspace_id: string;
  original_filename: string;
  storage_path: string;
  account_number: string | null;
  account_holder_name: string | null;
  period_month: number | null;
  period_year: number | null;
  currency: string;
  opening_balance: string; // NUMERIC(18,2) returned as string or number; normalized to string
  closing_balance_pdf: string | null;
  closing_balance_calculated: string;
  is_balanced: boolean;
  created_at: string;
}

export interface StatementTransaction {
  id: string;
  statement_id: string;
  row_number: number;
  transaction_date: string; // YYYY-MM-DD
  description: string;
  debit: string | null;
  credit: string | null;
  running_balance: string;
  account_classification: AccountClassification | null;
  note: string | null;
  created_at: string;
}

export type DebtTaxType = "PPN" | "NON_PPN";

export const DEBT_DOCUMENT_TYPES = [
  "INVOICE",
  "INVOICE_FAKTUR_PAJAK",
  "KWITANSI",
  "NOTA",
  "PROFORMA",
] as const;

export type DebtDocumentType = string;

export const DEBT_CATEGORY_PRESETS = [
  "Gas & Cryogenic",
  "Logistik & Ekspedisi",
  "Otomotif & Armada",
  "Jasa & Sewa Alat",
  "Material & Teknik",
  "Operasional & Umum",
] as const;

export type DebtStatus = "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE";

export type AgingBucket =
  | "NOT_DUE"
  | "0_30"
  | "31_60"
  | "61_90"
  | "OVER_90";

export interface DebtBranch {
  id: string;
  workspace_id: string;
  name: string;
  company_name: string | null;
  description: string | null;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface DebtVendor {
  id: string;
  branch_id: string;
  sheet_name: string | null;
  vendor_name: string;
  category: string;
  tax_type: DebtTaxType;
  address: string | null;
  phone: string | null;
  bank_name: string | null;
  bank_account_holder: string | null;
  bank_account_number: string | null;
  created_at: string;
  updated_at: string;
}

export interface DebtTransaction {
  id: string;
  branch_id: string;
  vendor_id: string;
  category: string;
  document_type?: DebtDocumentType;
  tax_invoice_no?: string | null;
  row_no: number | null;
  invoice_no: string | null;
  invoice_date: string | null; // YYYY-MM-DD
  invoice_received_date: string | null; // YYYY-MM-DD
  invoice_receipt_note: string | null;
  qty: string | null;
  unit: string | null;
  product_name: string;
  unit_price: string;
  amount: string;
  ppn_rate: string;
  ppn_amount: string;
  pph_type: string | null;
  pph_amount: string;
  other_fee: string;
  bank_admin_fee: string;
  total_amount: string;
  payment_date: string | null; // YYYY-MM-DD
  payment_amount: string;
  outstanding_balance: string;
  arrival_date: string | null; // YYYY-MM-DD
  due_date: string | null; // YYYY-MM-DD
  shift_to: string | null;
  notes: string | null;
  status: DebtStatus;
  created_at: string;
  updated_at: string;
}

export interface DebtPayment {
  id: string;
  transaction_id: string;
  payment_date: string; // YYYY-MM-DD
  amount: string;
  notes: string | null;
  created_at: string;
}

export type PettyCashDirection = "IN" | "OUT";
export type PettyCashVoucherStatus = "DRAFT" | "APPROVED";
export type PettyCashPaperSize = "A4" | "A5" | "LETTER";
export type PettyCashOrientation = "PORTRAIT" | "LANDSCAPE";
export type PettyCashStylePreset = "INK_FRIENDLY" | "ACCENT_BLUE";

export interface PettyCashVault {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  opening_balance: string;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface PettyCashVaultLog {
  id: string;
  workspace_id: string;
  vault_id: string;
  user_id: string | null;
  user_email: string | null;
  previous_balance: string;
  new_balance: string;
  reason: string;
  created_at: string;
}

export interface PettyCashBalanceLog {
  id: string;
  workspace_id: string;
  vault_id: string;
  previous_balance: string;
  new_balance: string;
  reason: string;
  changed_by_email: string | null;
  created_at: string;
}

export interface PettyCashItem {
  id: string;
  voucher_id: string;
  row_number: number;
  description: string;
  amount: string;
  created_at: string;
}

export interface PettyCashVoucher {
  id: string;
  workspace_id: string;
  vault_id: string;
  voucher_no: string;
  voucher_date: string; // YYYY-MM-DD
  direction: PettyCashDirection;
  general_description: string;
  budget_code: string | null;
  account_classification: AccountClassification | null;
  total_amount: string;
  created_by_name: string | null;
  approved_by_name: string | null;
  status: PettyCashVoucherStatus;
  notes: string | null;
  attachments?: string[];
  creator_signature_data_url?: string | null;
  approver_signature_data_url?: string | null;
  approver_signed_at?: string | null;
  sign_token?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PettyCashVoucherWithItems extends PettyCashVoucher {
  items: PettyCashItem[];
}

export interface PettyCashPdfSettings {
  id: string;
  workspace_id: string;
  company_name: string;
  tagline: string | null;
  logo_data_url: string | null;
  show_logo: boolean;
  address: string | null;
  contact_info: string | null;
  npwp: string | null;
  footer_note: string | null;
  show_footer: boolean;
  paper_size: PettyCashPaperSize;
  orientation: PettyCashOrientation;
  style_preset: PettyCashStylePreset;
  show_budget_code: boolean;
  show_classification: boolean;
  min_voucher_rows: number;
  created_by_label: string;
  approved_by_label: string;
  updated_at: string;
}

export type ReimbursementType = "PENGAJUAN" | "REIMBURSEMENT";
export type ReimbursementStatus =
  | "DRAFT"
  | "PENDING_SIGN"
  | "APPROVED"
  | "PAID"
  | "REJECTED";

export interface ReimbursementItem {
  id: string;
  request_id: string;
  row_number: number;
  description: string;
  amount: string;
  notes: string | null;
}

export interface ReimbursementRequest {
  id: string;
  workspace_id: string;
  request_no: string;
  request_type: ReimbursementType;
  request_date: string;
  requester_name: string;
  requester_division: string | null;
  title: string;
  category: string | null;
  payment_method: string | null;
  bank_account_info: string | null;
  total_amount: string;
  status: ReimbursementStatus;
  notes: string | null;
  attachments?: string[];
  creator_signature_data_url?: string | null;
  approver_name: string | null;
  approver_signature_data_url?: string | null;
  approver_signed_at?: string | null;
  sign_token?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReimbursementRequestWithItems extends ReimbursementRequest {
  items: ReimbursementItem[];
}

export type CashAccountType = "BANK" | "CASH" | "PETTY_CASH" | "EWALLET";
export type CashTransferType = "INTERNAL_TRANSFER" | "PETTY_CASH_REPLENISHMENT";
export type CashflowInvoiceKind = "RECEIVABLE" | "PAYABLE";
export type CashflowInvoiceStatus = "UNPAID" | "PARTIAL" | "PAID" | "OVERDUE";
export type RecurringFrequency = "WEEKLY" | "MONTHLY" | "YEARLY";

export interface CashAccount {
  id: string;
  workspace_id: string;
  name: string;
  account_type: CashAccountType;
  opening_balance: string;
  currency: string;
  max_tx_limit: string | null;
  linked_vault_id: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CashTransfer {
  id: string;
  workspace_id: string;
  from_account_id: string;
  to_account_id: string;
  transfer_date: string;
  amount: string;
  transfer_type: CashTransferType;
  notes: string | null;
  created_by_email: string | null;
  created_at: string;
}

export interface CashTransaction {
  id: string;
  workspace_id: string;
  account_id: string;
  tx_date: string;
  direction: "IN" | "OUT";
  amount: string;
  category: string;
  project_tag: string | null;
  division_tag: string | null;
  description: string;
  attachments?: string[];
  source_type: string | null;
  source_id: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface CashflowInvoice {
  id: string;
  workspace_id: string;
  kind: CashflowInvoiceKind;
  party_name: string;
  invoice_no: string | null;
  issue_date: string;
  due_date: string;
  total_amount: string;
  paid_amount: string;
  outstanding_balance: string;
  status: CashflowInvoiceStatus;
  category: string;
  project_tag: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CashflowInvoicePayment {
  id: string;
  workspace_id: string;
  invoice_id: string;
  account_id: string;
  cash_transaction_id: string | null;
  payment_date: string;
  amount: string;
  notes: string | null;
  created_at: string;
}

export interface CashflowRecurringRule {
  id: string;
  workspace_id: string;
  account_id: string;
  direction: "IN" | "OUT";
  title: string;
  category: string;
  project_tag: string | null;
  division_tag: string | null;
  amount: string;
  frequency: RecurringFrequency;
  next_run_date: string;
  is_active: boolean;
  last_generated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CashflowPeriodLock {
  id: string;
  workspace_id: string;
  period_year: number;
  period_month: number;
  reason: string;
  locked_by_email: string | null;
  locked_at: string;
}

export interface CashflowAuditLog {
  id: string;
  workspace_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_email: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface CashflowReportLink {
  id: string;
  workspace_id: string;
  title: string;
  date_from: string;
  date_to: string;
  account_id: string | null;
  share_token: string;
  access_code: string;
  expires_at: string | null;
  is_active: boolean;
  created_by_email: string | null;
  created_at: string;
}

export type EmployeeLoanStatus = "ACTIVE" | "PAID";
export type EmployeeInstallmentStatus = "UNPAID" | "PARTIAL" | "PAID";

export interface EmployeeLoanInstallment {
  id: string;
  workspace_id: string;
  loan_id: string;
  installment_no: number;
  due_date: string;
  amount_due: string;
  amount_paid: string;
  status: EmployeeInstallmentStatus;
  paid_at: string | null;
  account_id: string | null;
  cash_transaction_id: string | null;
  notes: string | null;
}

export interface EmployeeLoan {
  id: string;
  workspace_id: string;
  loan_no: string;
  employee_name: string;
  employee_division: string | null;
  loan_date: string;
  account_id: string | null;
  cash_transaction_id: string | null;
  principal_amount: string;
  tenor_count: number;
  first_due_date: string;
  paid_amount: string;
  remaining_balance: string;
  status: EmployeeLoanStatus;
  notes: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeLoanWithInstallments extends EmployeeLoan {
  installments: EmployeeLoanInstallment[];
}
