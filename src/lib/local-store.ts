import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  AccountClassification,
  MappingRule,
  Statement,
  StatementTransaction,
  Workspace,
} from "@/types/database";

const LOCAL_DIR = path.join(process.cwd(), ".local-dev");
const UPLOADS_DIR = path.join(LOCAL_DIR, "uploads");
const DB_PATH = path.join(LOCAL_DIR, "db.json");

export const LOCAL_USER = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "dev@anyconverter.local",
};

const LOCAL_WORKSPACE_ID = "00000000-0000-4000-8000-000000000010";

interface LocalDatabase {
  workspace: Workspace;
  mapping_rules: MappingRule[];
  statements: Statement[];
  statement_transactions: StatementTransaction[];
}

function createInitialDb(): LocalDatabase {
  const now = new Date().toISOString();
  return {
    workspace: {
      id: LOCAL_WORKSPACE_ID,
      user_id: LOCAL_USER.id,
      name: "Local Dev Workspace",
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
  return JSON.parse(raw) as LocalDatabase;
}

function writeDb(db: LocalDatabase) {
  ensureLocalDirs();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export function localGetWorkspace(): Workspace {
  return readDb().workspace;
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
