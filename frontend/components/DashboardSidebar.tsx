'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Database, FileSpreadsheet, Plus, Server, ChevronRight,
  Layers, MoreVertical, Pencil, Trash2, X, Check, AlertTriangle,
  LogOut, Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useAuth } from '@/lib/auth-context';
import { getDatasets, deleteDataset, type Dataset as ApiDataset } from '@/lib/api';

// ─── Dataset type ─────────────────────────────────────────────────────────────
// Normalised shape used throughout the sidebar
export interface Dataset {
  id: string;
  name: string;
  type: string;
  format: string;
  status: 'ready' | 'processing' | 'failed';
  createdAt?: string;
}

// Re-export for backward compat with chat page imports
export const mockDatasets: Dataset[] = [];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Map the backend API Dataset shape → internal Dataset shape */
function mapDataset(d: ApiDataset): Dataset {
  return {
    id: d.dataset_id,
    name: d.dataset_name,
    type: d.db_type,
    format: d.db_type.toLowerCase(),   // e.g. 'csv', 'sql', 'nosql', 'postgresql', 'mysql'
    status: d.status === 'ready' ? 'ready' : d.status === 'failed' ? 'failed' : 'processing',
    createdAt: d.created_at,
  };
}

// ─── Component ────────────────────────────────────────────────────────────────

interface DashboardSidebarProps {
  activeDatasetId?: string;
  onCloseMobile?: () => void;
}

export function DashboardSidebar({ activeDatasetId, onCloseMobile }: DashboardSidebarProps) {
  const router = useRouter();
  const { userEmail, userId, userName, logout } = useAuth();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [isLoadingDatasets, setIsLoadingDatasets] = useState(true);
  const [loadError, setLoadError] = useState('');

  // ── context menu state ──
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // ── rename modal state (local-only display name) ──
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  // ── delete confirm state ──
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // ─── load datasets from backend ──────────────────────────────────────────
  const loadDatasets = useCallback(async () => {
    setIsLoadingDatasets(true);
    setLoadError('');
    try {
      const raw = await getDatasets();
      setDatasets(raw.map(mapDataset));
    } catch (err: any) {
      setLoadError(err?.message ?? 'Failed to load datasets');
    } finally {
      setIsLoadingDatasets(false);
    }
  }, []);

  useEffect(() => {
    loadDatasets();
  }, [loadDatasets]);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpenId) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpenId(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpenId]);

  // Focus rename input when modal opens
  useEffect(() => {
    if (renamingId) {
      setTimeout(() => renameInputRef.current?.focus(), 50);
    }
  }, [renamingId]);

  // ─── actions ──────────────────────────────────────────────────────────────

  const openRename = (dataset: Dataset) => {
    setMenuOpenId(null);
    setRenamingId(dataset.id);
    setRenameValue(dataset.name);
  };

  /** Rename is local display-only — no backend endpoint specified */
  const commitRename = () => {
    if (!renamingId || !renameValue.trim()) return;
    setDatasets(prev =>
      prev.map(d => d.id === renamingId ? { ...d, name: renameValue.trim() } : d)
    );
    setRenamingId(null);
  };

  const openDelete = (id: string) => {
    setMenuOpenId(null);
    setDeletingId(id);
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    try {
      await deleteDataset(deletingId);
      setDatasets(prev => prev.filter(d => d.id !== deletingId));
      setDeletingId(null);
      if (activeDatasetId === deletingId) {
        router.push('/dashboard');
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to delete dataset');
    }
  };

  // ─── helpers ──────────────────────────────────────────────────────────────

  const getFormatIcon = (format: string, active: boolean) => {
    const cls = `h-4 w-4 shrink-0 ${active ? 'text-brand-accent' : 'text-brand-textMuted/70'}`;
    switch (format.toLowerCase()) {
      case 'csv':
      case 'excel':
        return <FileSpreadsheet className={cls} />;
      case 'nosql':
      case 'mongodb':
        return <Layers className={cls} />;
      case 'postgresql':
      case 'mysql':
      case 'sql':
        return <Server className={cls} />;
      default:
        return <Database className={cls} />;
    }
  };

  const getFormatBadge = (format: string) => {
    const f = format.toLowerCase();
    switch (f) {
      case 'csv':        return <Badge variant="secondary"  className="text-[9px] px-1.5 py-0 select-none">CSV</Badge>;
      case 'parquet':    return <Badge variant="secondary"    className="text-[9px] px-1.5 py-0 border-brand-accentViolet/30 text-brand-accentViolet select-none">Parquet</Badge>;
      case 'postgresql': return <Badge variant="default"   className="text-[9px] px-1.5 py-0 bg-blue-500/10   text-blue-400   border-blue-500/20 select-none">Postgres</Badge>;
      case 'mysql':      return <Badge variant="default"   className="text-[9px] px-1.5 py-0 bg-amber-500/10  text-amber-500  border-amber-500/20 select-none">MySQL</Badge>;
      case 'sql':        return <Badge variant="default"   className="text-[9px] px-1.5 py-0 bg-sky-500/10    text-sky-400    border-sky-500/20 select-none">SQL</Badge>;
      case 'nosql':
      case 'mongodb':    return <Badge variant="default"   className="text-[9px] px-1.5 py-0 bg-orange-500/10 text-orange-400 border-orange-500/20 select-none">NoSQL</Badge>;
      default:           return null;
    }
  };

  const datasetBeingDeleted = datasets.find(d => d.id === deletingId);

  // User display: show userName, fallback to email, fallback to ID
  const displayUser = userName || userEmail || userId;
  const userLabel = displayUser ? (userName ? userName : (userEmail ? displayUser : displayUser.slice(0, 8) + '...')) : 'My Account';
  const userInitial = displayUser ? displayUser.charAt(0).toUpperCase() : 'U';

  return (
    <>
      {/* ── Rename Modal ──────────────────────────────────────────────── */}
      {renamingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm bg-brand-card border border-brand-border rounded-2xl p-6 shadow-2xl animate-slideFade">
            <h3 className="text-base font-bold text-brand-text mb-1">Rename Dataset</h3>
            <p className="text-xs text-brand-textMuted mb-4 font-medium">Enter a new name for this workspace.</p>
            <input
              ref={renameInputRef}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') setRenamingId(null);
              }}
              className="w-full px-4 py-2.5 rounded-xl border border-brand-border bg-brand-input text-brand-text text-sm font-semibold placeholder:text-brand-textMuted/50 focus:outline-none focus:ring-2 focus:ring-brand-accent/40 mb-4"
              placeholder="Dataset name…"
            />
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" size="sm" onClick={() => setRenamingId(null)} className="flex items-center gap-1.5">
                <X className="h-3.5 w-3.5" /> Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={commitRename} className="flex items-center gap-1.5" disabled={!renameValue.trim()}>
                <Check className="h-3.5 w-3.5" /> Save
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ──────────────────────────────────────── */}
      {deletingId && datasetBeingDeleted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-sm bg-brand-card border border-red-500/20 rounded-2xl p-6 shadow-2xl animate-slideFade">
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 rounded-lg bg-red-500/10 text-red-500 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-brand-text">Delete Dataset?</h3>
                <p className="text-xs text-brand-textMuted mt-1 font-medium leading-relaxed">
                  Delete <span className="font-bold text-brand-text">"{datasetBeingDeleted.name}"</span>? This can't be undone and all associated chat history will be lost.
                </p>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" size="sm" onClick={() => setDeletingId(null)} className="flex items-center gap-1.5">
                <X className="h-3.5 w-3.5" /> Cancel
              </Button>
              <Button size="sm" onClick={confirmDelete} className="flex items-center gap-1.5 bg-red-500 hover:bg-red-600 border-red-500 text-white shadow-none">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Sidebar ───────────────────────────────────────────────────── */}
      <aside className="w-full lg:w-72 border-r border-brand-border bg-brand-card/20 backdrop-blur-md flex flex-col h-full shrink-0 select-none">
        {/* Header */}
        <div className="p-4 border-b border-brand-border/60 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-textMuted/85">
              Dataset workspaces
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-input border border-brand-borderMuted text-brand-textMuted">
              {isLoadingDatasets ? '…' : `${datasets.length} total`}
            </span>
          </div>
          <Link href="/upload" onClick={onCloseMobile} className="w-full group">
            <div className="w-full flex items-center justify-center gap-2 rounded-xl text-xs font-bold py-2 px-3 bg-transparent border border-brand-border text-brand-text group-hover:bg-brand-input group-hover:border-brand-accent/50 select-none min-h-[40px] transition-all duration-150 ease-out group-hover:scale-[1.015] group-hover:-translate-y-0.5 group-active:scale-[0.97] cursor-pointer">
              <Plus className="h-4 w-4 text-brand-accent" />
              Upload Dataset
            </div>
          </Link>
          {datasets.length > 0 && (
            <Link href="/create-dataset" onClick={onCloseMobile} className="w-full mt-1 group">
              <div className="w-full flex items-center justify-center gap-2 rounded-xl text-xs font-bold py-2 px-3 border border-brand-accent/30 text-brand-accent bg-brand-accent/5 group-hover:bg-brand-accent/10 select-none min-h-[40px] transition-all duration-150 ease-out group-hover:scale-[1.015] group-hover:-translate-y-0.5 group-active:scale-[0.97] cursor-pointer">
                <Database className="h-4 w-4" />
                Create Database
              </div>
            </Link>
          )}
        </div>

        {/* Dataset List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 flex flex-col">
          {isLoadingDatasets ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 py-8">
              <Loader2 className="h-6 w-6 text-brand-accent/50 mb-2.5 animate-spin" />
              <span className="text-xs font-semibold text-brand-textMuted">Loading datasets...</span>
            </div>
          ) : loadError ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 py-8 gap-3">
              <AlertTriangle className="h-6 w-6 text-red-400 mb-1" />
              <span className="text-xs font-bold text-brand-text">Failed to load</span>
              <p className="text-[10px] text-brand-textMuted leading-relaxed">{loadError}</p>
              <Button variant="secondary" size="sm" onClick={loadDatasets} className="text-[10px] min-h-[32px]">
                Retry
              </Button>
            </div>
          ) : datasets.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 py-8 select-none">
              <Database className="h-8 w-8 text-brand-textMuted/35 mb-2.5 animate-pulse" />
              <span className="text-xs font-bold text-brand-text">No datasets uploaded</span>
              <p className="text-[10px] text-brand-textMuted mt-1 max-w-[190px] leading-relaxed">
                Upload a SQL dump, JSON/BSON, Parquet or CSV file to start querying.
              </p>
            </div>
          ) : (
            datasets.map((dataset) => {
              const isActive = activeDatasetId === dataset.id;
              const isMenuOpen = menuOpenId === dataset.id;

              return (
                <div key={dataset.id} className="flex flex-col">
                  <div className="relative group/row">
                    <Link
                      href={`/chat/${dataset.id}`}
                      onClick={onCloseMobile}
                      className="block"
                    >
                      <div
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                          isActive
                            ? 'bg-brand-accent/8 border-brand-accent/35 dark:border-brand-accent/30 text-brand-text shadow-sm'
                            : 'border-transparent text-brand-textMuted hover:bg-brand-input hover:text-brand-text'
                        }`}
                      >
                        <div className="flex items-center gap-3 overflow-hidden">
                          <div className={`p-2 rounded-lg shrink-0 ${isActive ? 'bg-brand-accent/15' : 'bg-brand-input border border-brand-border/40'}`}>
                            {getFormatIcon(dataset.format, isActive)}
                          </div>
                          <div className="overflow-hidden flex flex-col gap-0.5 text-left">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold truncate leading-tight">
                                {dataset.name}
                              </span>
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                  dataset.status === 'ready'
                                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                                    : dataset.status === 'failed'
                                    ? 'bg-red-500'
                                    : 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)] animate-pulse'
                                }`}
                                title={dataset.status === 'ready' ? 'Ready' : dataset.status === 'failed' ? 'Failed' : 'Processing...'}
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-brand-textMuted/75 font-semibold">
                                {dataset.type}
                              </span>
                              {getFormatBadge(dataset.format)}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${isActive ? 'text-brand-accent translate-x-0.5' : 'text-brand-textMuted/30'}`} />
                      </div>
                    </Link>

                    {/* 3-dot menu button */}
                    <div className="absolute right-9 top-1/2 -translate-y-1/2 opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setMenuOpenId(isMenuOpen ? null : dataset.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-brand-border text-brand-textMuted hover:text-brand-text transition-colors focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                        aria-label="Dataset options"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Options Menu */}
                  {isMenuOpen && (
                    <div
                      ref={menuRef}
                      className="mt-1.5 mb-2 mx-1 rounded-xl bg-brand-input border border-brand-border/60 overflow-hidden animate-slideFade shadow-inner relative z-10"
                    >
                      <div className="flex items-center divide-x divide-brand-border/60">
                        <button
                          type="button"
                          onClick={() => openRename(dataset)}
                          className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-brand-text hover:bg-brand-card transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5 text-brand-textMuted" />
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => openDelete(dataset.id)}
                          className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-red-500 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer — user info + logout */}
        <div className="p-4 border-t border-brand-border/60 bg-brand-input/20 flex items-center gap-3 mt-auto">
          <div className="w-8 h-8 rounded-full bg-brand-accent/20 border border-brand-accent/30 flex items-center justify-center text-xs font-bold text-brand-accent shrink-0">
            {userInitial}
          </div>
          <div className="overflow-hidden flex flex-col text-left flex-1 min-w-0">
            <span className="text-xs font-bold text-brand-text leading-tight truncate">{userLabel}</span>
            <span className="text-[10px] text-brand-textMuted font-semibold">Workspace</span>
          </div>
          <button
            type="button"
            onClick={logout}
            className="p-1.5 rounded-lg text-brand-textMuted hover:text-red-400 hover:bg-red-400/10 transition-colors focus:outline-none shrink-0"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>
    </>
  );
}
