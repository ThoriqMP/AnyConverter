"use client";

import { useState } from "react";
import { Plus, Trash2, Pencil, Check, X, Loader2 } from "lucide-react";
import {
  ACCOUNT_CLASSIFICATIONS,
  type AccountClassification,
  type MappingRule,
} from "@/types/database";
import {
  createRuleAction,
  deleteRuleAction,
  updateRuleAction,
} from "@/app/actions/rules";

interface RulesManagerClientProps {
  initialRules: MappingRule[];
}

export function RulesManagerClient({ initialRules }: RulesManagerClientProps) {
  const [rules, setRules] = useState<MappingRule[]>(initialRules);
  const [keyword, setKeyword] = useState("");
  const [classification, setClassification] =
    useState<AccountClassification>("Beban");
  const [defaultNote, setDefaultNote] = useState("");
  const [priority, setPriority] = useState(10);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    keyword: string;
    account_classification: AccountClassification;
    default_note: string;
    priority: number;
  } | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);

    const res = await createRuleAction({
      keyword,
      account_classification: classification,
      default_note: defaultNote || null,
      priority,
    });

    setCreating(false);
    if (res.error || !res.rule) {
      setError(res.error ?? "Gagal menambah aturan.");
      return;
    }

    setRules((prev) =>
      [res.rule as MappingRule, ...prev].sort((a, b) => b.priority - a.priority)
    );
    setKeyword("");
    setDefaultNote("");
    setPriority(10);
  }

  function startEdit(rule: MappingRule) {
    setEditingId(rule.id);
    setEditDraft({
      keyword: rule.keyword,
      account_classification: rule.account_classification,
      default_note: rule.default_note ?? "",
      priority: rule.priority,
    });
  }

  async function saveEdit(id: string) {
    if (!editDraft) return;
    setError(null);
    const res = await updateRuleAction(id, {
      keyword: editDraft.keyword,
      account_classification: editDraft.account_classification,
      default_note: editDraft.default_note || null,
      priority: editDraft.priority,
    });

    if (res.error || !res.rule) {
      setError(res.error ?? "Gagal memperbarui aturan.");
      return;
    }

    setRules((prev) =>
      prev
        .map((r) => (r.id === id ? (res.rule as MappingRule) : r))
        .sort((a, b) => b.priority - a.priority)
    );
    setEditingId(null);
    setEditDraft(null);
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus aturan klasifikasi ini?")) return;
    setError(null);
    const res = await deleteRuleAction(id);
    if (res.error) {
      setError(res.error);
      return;
    }
    setRules((prev) => prev.filter((r) => r.id !== id));
  }

  return (
    <div className="space-y-6">
      {/* Add Rule Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">
          Tambah Aturan Baru
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Kata Kunci (Deskripsi BCA)
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder='Contoh: "SALARY", "BIAYA ADM"'
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Klasifikasi Akun
            </label>
            <select
              value={classification}
              onChange={(e) =>
                setClassification(e.target.value as AccountClassification)
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            >
              {ACCOUNT_CLASSIFICATIONS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Keterangan Default
            </label>
            <input
              type="text"
              value={defaultNote}
              onChange={(e) => setDefaultNote(e.target.value)}
              placeholder="Contoh: Biaya Admin Bank"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Prioritas
            </label>
            <input
              type="number"
              min={0}
              max={1000}
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>
        </div>

        {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-900 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Simpan Aturan
          </button>
        </div>
      </form>

      {/* Rules List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Keyword</th>
                <th className="px-4 py-3 font-semibold">Klasifikasi Akun</th>
                <th className="px-4 py-3 font-semibold">Keterangan Default</th>
                <th className="px-4 py-3 font-semibold text-center w-24">
                  Prioritas
                </th>
                <th className="px-4 py-3 font-semibold text-right w-28">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada aturan klasifikasi di workspace Anda.
                  </td>
                </tr>
              ) : (
                rules.map((rule) => {
                  const isEditing = editingId === rule.id && editDraft;
                  return (
                    <tr key={rule.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.keyword}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                keyword: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                          />
                        ) : (
                          rule.keyword
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <select
                            value={editDraft.account_classification}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                account_classification: e.target
                                  .value as AccountClassification,
                              })
                            }
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            {ACCOUNT_CLASSIFICATIONS.map((cls) => (
                              <option key={cls} value={cls}>
                                {cls}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-900 border border-blue-200">
                            {rule.account_classification}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.default_note}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                default_note: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                          />
                        ) : (
                          rule.default_note ?? (
                            <span className="text-slate-400">-</span>
                          )
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs text-slate-700">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editDraft.priority}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                priority: Number(e.target.value) || 0,
                              })
                            }
                            className="w-16 px-2 py-1 text-xs border border-slate-300 rounded text-center"
                          />
                        ) : (
                          rule.priority
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void saveEdit(rule.id)}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              title="Simpan"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft(null);
                              }}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                              title="Batal"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(rule)}
                              className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(rule.id)}
                              className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
