import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_FILE = path.join(ROOT, "project-audit-report.md");

const IGNORE_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  ".vercel",
  "dist",
  "build",
  "coverage",
  ".turbo",
]);

const CODE_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".sql",
  ".css",
  ".json",
  ".md",
]);

function walk(dir, depth = 0, maxDepth = 6) {
  if (depth > maxDepth) return [];
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  const results = [];
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(ROOT, fullPath);
    results.push({
      name: entry.name,
      relPath,
      fullPath,
      isDir: entry.isDirectory(),
      depth,
    });
    if (entry.isDirectory()) {
      results.push(...walk(fullPath, depth + 1, maxDepth));
    }
  }
  return results;
}

function getAllFiles(dir) {
  return walk(dir, 0, 12).filter((item) => !item.isDir);
}

function detectRoutes(files) {
  const routes = [];
  for (const f of files) {
    const norm = f.relPath.replaceAll("\\", "/");
    const match = norm.match(/^(?:src\/)?app\/(.*)\/page\.(tsx|ts|jsx|js)$/);
    const rootPage = norm.match(/^(?:src\/)?app\/page\.(tsx|ts|jsx|js)$/);
    const apiRoute = norm.match(/^(?:src\/)?app\/api\/(.*)\/route\.(tsx|ts|jsx|js)$/);

    if (rootPage) {
      routes.push({ kind: "PAGE", route: "/", file: norm });
    } else if (match) {
      const clean = "/" + match[1].replace(/\(.*?\)\//g, "");
      routes.push({ kind: "PAGE", route: clean, file: norm });
    } else if (apiRoute) {
      routes.push({ kind: "API", route: "/api/" + apiRoute[1], file: norm });
    }
  }
  return routes.sort((a, b) => a.route.localeCompare(b.route));
}

function analyzeFile(filePath, relPath) {
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split("\n");
  const isClient =
    content.trimStart().startsWith('"use client"') ||
    content.trimStart().startsWith("'use client'");
  const links = [...content.matchAll(/href=["'`]([^"'`]+)["'`]/g)].map(
    (m) => m[1]
  );
  const pushes = [...content.matchAll(/router\.(?:push|replace)\(["'`]([^"'`]+)["'`]\)/g)].map(
    (m) => m[1]
  );
  const serverActions = [...content.matchAll(/from\s+["'`](@\/app\/actions\/[^"'`]+)["'`]/g)].map(
    (m) => m[1]
  );
  const supabaseCalls = [
    ...content.matchAll(/\.from\(["'`]([^"'`]+)["'`]\)/g),
  ].map((m) => m[1]);

  return {
    linesCount: lines.length,
    isClient,
    links: [...new Set(links)],
    pushes: [...new Set(pushes)],
    serverActions: [...new Set(serverActions)],
    supabaseTables: [...new Set(supabaseCalls)],
    content,
  };
}

const treeItems = walk(ROOT, 0, 5);
const allFiles = getAllFiles(ROOT);
const routes = detectRoutes(allFiles);

const targetFiles = allFiles.filter((f) => {
  const norm = f.relPath.replaceAll("\\", "/");
  if (norm === "package-lock.json") return false;
  const ext = path.extname(norm);
  return (
    CODE_EXTS.has(ext) &&
    (norm.startsWith("src/") ||
      norm.startsWith("supabase/") ||
      norm === "package.json" ||
      norm === "next.config.ts" ||
      norm === "next.config.mjs")
  );
});

const analyzed = targetFiles.map((f) => ({
  ...f,
  norm: f.relPath.replaceAll("\\", "/"),
  info: analyzeFile(f.fullPath, f.relPath),
}));

// Ringkasan di Terminal
console.log("=== RINGKASAN AUDIT PROYEK ===");
console.log(`Total item tree (kedalaman <= 5): ${treeItems.length}`);
console.log(`Total file dianalisis: ${analyzed.length}`);
console.log(`Total route terdeteksi: ${routes.length}`);
console.log("");
console.log("--- RUTE & API ---");
for (const r of routes) {
  console.log(`[${r.kind}] ${r.route} -> ${r.file}`);
}

// Susun Laporan Lengkap Markdown
let md = `# Audit Proyek & UX Flow\n\n`;
md += `- **Root:** \`${ROOT}\`\n`;
md += `- **Total File Dianalisis:** ${analyzed.length}\n`;
md += `- **Total Route Terdeteksi:** ${routes.length}\n\n`;

md += `## 1. Struktur Folder (Kedalaman <= 5)\n\n\`\`\`text\n`;
for (const item of treeItems) {
  const indent = "  ".repeat(item.depth);
  md += `${indent}${item.isDir ? "[DIR] " : ""}${item.name}\n`;
}
md += `\`\`\`\n\n`;

md += `## 2. Peta Navigasi & Route\n\n`;
md += `| Tipe | Route | File |\n| --- | --- | --- |\n`;
for (const r of routes) {
  md += `| ${r.kind} | \`${r.route}\` | \`${r.file}\` |\n`;
}
md += `\n`;

md += `## 3. Ringkasan UX Flow per File\n\n`;
for (const item of analyzed) {
  const { isClient, linesCount, links, pushes, serverActions, supabaseTables } =
    item.info;
  if (
    !links.length &&
    !pushes.length &&
    !serverActions.length &&
    !supabaseTables.length &&
    !item.norm.includes("/page.") &&
    !item.norm.includes("AppShell")
  ) {
    continue;
  }
  md += `### \`${item.norm}\` (${linesCount} baris, ${isClient ? "Client" : "Server/Module"})\n`;
  if (links.length) md += `- **Link (\`href\`):** ${links.map((x) => `\`${x}\``).join(", ")}\n`;
  if (pushes.length) md += `- **Router Push/Replace:** ${pushes.map((x) => `\`${x}\``).join(", ")}\n`;
  if (serverActions.length) md += `- **Server Actions:** ${serverActions.map((x) => `\`${x}\``).join(", ")}\n`;
  if (supabaseTables.length) md += `- **Tabel Supabase:** ${supabaseTables.map((x) => `\`${x}\``).join(", ")}\n`;
  md += `\n`;
}

md += `## 4. Isi Lengkap File\n\n`;
for (const item of analyzed) {
  const ext = path.extname(item.norm).replace(".", "") || "txt";
  md += `### \`${item.norm}\`\n\n\`\`\`${ext}\n${item.info.content}\n\`\`\`\n\n`;
}

fs.writeFileSync(OUT_FILE, md, "utf8");
console.log(`\nLaporan lengkap tersimpan di: ${OUT_FILE}`);
