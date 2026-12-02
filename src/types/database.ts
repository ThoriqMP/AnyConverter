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

export interface Workspace {
  id: string;
  user_id: string;
  name: string;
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
