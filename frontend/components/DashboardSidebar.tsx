import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Database, FileSpreadsheet, Plus, Server, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export interface Dataset {
  id: string;
  name: string;
  type: string;
  format: 'csv' | 'postgresql' | 'parquet' | 'mysql';
  status: 'ready' | 'processing';
}

export const mockDatasets: Dataset[] = [];

interface DashboardSidebarProps {
  activeDatasetId?: string;
  onCloseMobile?: () => void;
}

export function DashboardSidebar({ activeDatasetId, onCloseMobile }: DashboardSidebarProps) {
  const [datasets, setDatasets] = useState<Dataset[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem('promptql_datasets');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        const filtered = parsed.filter((d: Dataset) => !['sales', 'users', 'retention', 'inventory', 'fulfillment'].includes(d.id));
        setDatasets(filtered);
      } catch (e) {
        setDatasets([]);
      }
    } else {
      setDatasets([]);
    }
  }, []);

  const getFormatIcon = (format: Dataset['format'], active: boolean) => {
    const iconClass = `h-4.5 w-4.5 shrink-0 ${active ? 'text-brand-accent' : 'text-brand-textMuted/70'}`;
    switch (format) {
      case 'csv':
        return <FileSpreadsheet className={iconClass} />;
      case 'parquet':
        return <Server className={iconClass} />;
      default:
        return <Database className={iconClass} />;
    }
  };

  const getFormatBadge = (format: Dataset['format']) => {
    switch (format) {
      case 'csv':
        return <Badge variant="secondary" className="text-[9px] px-1.5 py-0 select-none">CSV</Badge>;
      case 'parquet':
        return <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-brand-accentViolet/30 text-brand-accentViolet select-none">Parquet</Badge>;
      case 'postgresql':
        return <Badge variant="default" className="text-[9px] px-1.5 py-0 bg-blue-500/10 text-blue-400 border-blue-500/20 select-none">Postgres</Badge>;
      case 'mysql':
        return <Badge variant="default" className="text-[9px] px-1.5 py-0 bg-amber-500/10 text-amber-500 border-amber-500/20 select-none">MySQL</Badge>;
    }
  };

  return (
    <aside className="w-full lg:w-72 border-r border-brand-border bg-brand-card/20 backdrop-blur-md flex flex-col h-full shrink-0 select-none">
      {/* Header with Add Button */}
      <div className="p-4 border-b border-brand-border/60 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-brand-textMuted/85">
            Dataset workspaces
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-input border border-brand-borderMuted text-brand-textMuted">
            {datasets.length} total
          </span>
        </div>
        <Link href="/upload" onClick={onCloseMobile} className="w-full">
          <Button variant="outline" className="w-full flex items-center justify-center gap-2 rounded-xl text-xs font-bold py-2 px-3 hover:bg-brand-input focus:ring-brand-accent/20 focus:ring-2 select-none min-h-[40px]">
            <Plus className="h-4 w-4 text-brand-accent" />
            Connect Dataset
          </Button>
        </Link>
      </div>

      {/* Dataset List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 flex flex-col">
        {datasets.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 py-8 select-none">
            <Database className="h-8 w-8 text-brand-textMuted/35 mb-2.5 animate-pulse" />
            <span className="text-xs font-bold text-brand-text">No datasets connected</span>
            <p className="text-[10px] text-brand-textMuted mt-1 max-w-[190px] leading-relaxed">
              Connect a PostgreSQL, MySQL, Parquet or CSV workspace to start querying.
            </p>
          </div>
        ) : (
          datasets.map((dataset) => {
            const isActive = activeDatasetId === dataset.id;
            return (
              <Link 
                key={dataset.id} 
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
                    {/* Format icon wrapper */}
                    <div className={`p-2 rounded-lg shrink-0 ${isActive ? 'bg-brand-accent/15' : 'bg-brand-input border border-brand-border/40'}`}>
                      {getFormatIcon(dataset.format, isActive)}
                    </div>
                    
                    {/* Name and Format Info */}
                    <div className="overflow-hidden flex flex-col gap-0.5 text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold truncate leading-tight">
                          {dataset.name}
                        </span>
                        {/* Status indicator dot */}
                        <span 
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            dataset.status === 'ready' 
                              ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' 
                              : 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)] animate-pulse'
                          }`}
                          title={dataset.status === 'ready' ? 'Ready' : 'Processing...'}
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

                  <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${isActive ? 'text-brand-accent translate-x-0.5' : 'text-brand-textMuted/30 group-hover:text-brand-textMuted'}`} />
                </div>
              </Link>
            );
          })
        )}
      </div>

      {/* Bottom workspace footer info */}
      <div className="p-4 border-t border-brand-border/60 bg-brand-input/20 flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-brand-accent/20 border border-brand-accent/30 flex items-center justify-center text-xs font-bold text-brand-accent">
          S
        </div>
        <div className="overflow-hidden flex flex-col text-left">
          <span className="text-xs font-bold text-brand-text leading-tight truncate">Sifty Sandbox</span>
          <span className="text-[10px] text-brand-textMuted font-semibold">Developer Account</span>
        </div>
      </div>
    </aside>
  );
}
