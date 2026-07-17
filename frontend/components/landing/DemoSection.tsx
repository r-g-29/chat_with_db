'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import {
  Terminal,
  Table2,
  MessageSquare,
  Send,
  Sparkles,
  Database,
  FileSpreadsheet,
} from 'lucide-react';

import { DemoItem } from '@/components/landing/demoData';

type Message = {
  sender: 'user' | 'assistant';
  text: string;
  sql?: string;
  table?: Array<Record<string, string | number>>;
};

interface DemoSectionProps {
  demoQuestions: DemoItem[];
  activeTab: string;
  messages: Message[];
  isTyping: boolean;
  inputValue: string;
  setInputValue: (v: string) => void;
  onTabClick: (id: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function DemoSection({
  demoQuestions,
  activeTab,
  messages,
  isTyping,
  inputValue,
  setInputValue,
  onTabClick,
  onSubmit,
}: DemoSectionProps) {
  return (
    <section id="demo" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-brand-accent/5 to-transparent blur-[80px] pointer-events-none" />

      <div className="relative rounded-xl border border-brand-border bg-brand-card shadow-xl md:shadow-[0_20px_50px_rgba(0,0,0,0.3)] dark:md:shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden transition-all duration-200">
        {/* Title bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-brand-border-muted border-b border-brand-border">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#EF4444]/80" />
            <div className="w-3 h-3 rounded-full bg-[#F59E0B]/80" />
            <div className="w-3 h-3 rounded-full bg-[#10B981]/80" />
          </div>
          <div className="flex items-center gap-2 text-[10px] sm:text-xs font-semibold tracking-wider text-brand-textMuted uppercase select-none">
            <Terminal className="h-3.5 w-3.5 text-brand-accent animate-pulse" />
            PromptQL Sandbox Workspace
          </div>
          <div className="w-12" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 min-h-[500px]">
          {/* Sidebar */}
          <div className="bg-brand-border-muted/30 border-b lg:border-b-0 lg:border-r border-brand-border p-4 flex flex-col gap-5">
            <div>
              <h4 className="text-[10px] font-bold text-brand-textMuted uppercase tracking-widest mb-3">
                Datasets Connected
              </h4>
              <div className="space-y-1.5">
                {demoQuestions.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => onTabClick(q.id)}
                    className={`w-full flex items-center justify-between p-2 rounded-lg text-left text-xs font-medium border transition-all cursor-pointer ${
                      activeTab === q.id
                        ? 'bg-brand-accent/10 border-brand-accent/40 text-brand-accent font-bold'
                        : 'border-transparent text-brand-textMuted hover:bg-brand-border/40 hover:text-brand-text'
                    }`}
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      {q.id === 'sales' || q.id === 'inventory' ? (
                        <FileSpreadsheet className={`h-4 w-4 shrink-0 ${activeTab === q.id ? 'text-brand-accent' : 'text-brand-textMuted'}`} />
                      ) : (
                        <Database className={`h-4 w-4 shrink-0 ${activeTab === q.id ? 'text-brand-accent' : 'text-brand-textMuted'}`} />
                      )}
                      <span className="truncate text-[11px]">
                        {q.id === 'sales' ? 'e_commerce_sales.csv' :
                         q.id === 'users' ? 'users_db (PostgreSQL)' :
                         q.id === 'retention' ? 'customer_cohorts.parquet' :
                         q.id === 'inventory' ? 'inventory_stock.csv' :
                         'shipments_logs.db'}
                      </span>
                    </div>
                    <span className={`text-[8px] px-1.5 py-0.5 rounded-full ${activeTab === q.id ? 'bg-brand-accent/20 text-brand-accent' : 'bg-brand-border text-brand-textMuted'}`}>Active</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-[10px] font-bold text-brand-textMuted uppercase tracking-widest mb-2 select-none">
                Sample Prompts
              </h4>
              <div className="space-y-2">
                <p className="text-[11px] text-brand-textMuted/60 leading-relaxed">Click to test instant translation & execution:</p>
                <div className="space-y-1.5 max-h-[170px] overflow-y-auto pr-1">
                  {demoQuestions.map((q) => (
                    <button
                      key={q.id}
                      onClick={() => onTabClick(q.id)}
                      className={`w-full text-left p-2 bg-brand-input hover:bg-brand-border/40 border rounded-lg text-[10px] text-brand-text transition-all cursor-pointer leading-tight min-h-[40px] flex flex-col justify-center ${
                        activeTab === q.id ? 'border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent/20' : 'border-brand-border'
                      }`}
                    >
                      <span className={`w-full block line-clamp-2 ${activeTab === q.id ? 'text-brand-accent font-bold' : 'text-brand-textMuted'}`}>
                        &quot;{q.question}&quot;
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-auto pt-4 border-t border-brand-border hidden lg:block">
              <div className="flex items-center gap-2.5 p-2 rounded-lg bg-brand-input border border-brand-border">
                <div className="w-7 h-7 rounded-full bg-brand-accent/15 border border-brand-accent/30 flex items-center justify-center text-xs font-bold text-brand-accent">
                  S
                </div>
                <div className="overflow-hidden">
                  <p className="text-xs font-semibold text-brand-text leading-none">Sifty Database</p>
                  <span className="text-[10px] text-brand-textMuted">Free Workspace</span>
                </div>
              </div>
            </div>
          </div>

          {/* Chat Interface */}
          <div className="lg:col-span-3 flex flex-col bg-brand-card h-full">
            <div className="px-4 sm:px-6 py-3 border-b border-brand-border flex items-center justify-between bg-brand-border-muted/30 select-none">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4.5 w-4.5 text-brand-accent" />
                <span className="text-xs sm:text-sm font-semibold text-brand-text">Assistant Chat Session</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] sm:text-xs font-medium text-emerald-400">Connected</span>
              </div>
            </div>

            <div className="flex-1 p-4 sm:p-6 space-y-6 overflow-y-auto max-h-[360px] lg:max-h-[420px]">
              {messages.length === 0 && !isTyping && (
                <div className="h-full flex flex-col items-center justify-center text-center p-8">
                  <Sparkles className="h-8 w-8 text-brand-accent mb-3 opacity-50" />
                  <h5 className="text-sm font-semibold text-brand-text mb-1">Welcome to the Live Sandbox</h5>
                  <p className="text-xs text-brand-textMuted max-w-sm">
                    Select one of the datasets in the sidebar or click a sample prompt to see how PromptQL parses natural language into queries and outputs real data.
                  </p>
                </div>
              )}

              {messages.map((msg, idx) => (
                <div key={idx} className="space-y-4">
                  {msg.sender === 'user' && (
                    <div className="flex items-start justify-end gap-2.5">
                      <div className="max-w-[85%] bg-brand-accent text-white px-3.5 py-2 rounded-2xl rounded-tr-none text-xs sm:text-sm font-normal shadow-sm">
                        {msg.text}
                      </div>
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-brand-accent/25 border border-brand-accent/40 flex items-center justify-center text-xs font-bold text-brand-accent select-none">
                        U
                      </div>
                    </div>
                  )}

                  {msg.sender === 'assistant' && (
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-brand-accent to-brand-accentViolet flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0 select-none">
                        AI
                      </div>
                      <div className="flex-1 space-y-4 max-w-[90%]">
                        <div className="text-xs sm:text-sm leading-relaxed text-brand-text">{msg.text}</div>

                        {msg.sql && (
                          <div className="rounded-lg border border-brand-border bg-brand-bg overflow-hidden">
                            <div className="flex items-center justify-between px-3 py-1.5 border-b border-brand-border bg-brand-border-muted">
                              <span className="text-[9px] font-bold text-brand-accent uppercase tracking-wider flex items-center gap-1.5">
                                <Terminal className="h-3 w-3" /> Generated SQL Query
                              </span>
                            </div>
                            <pre className="p-3 text-[10px] sm:text-xs text-brand-textMuted font-mono overflow-x-auto leading-relaxed">
                              <code>{msg.sql}</code>
                            </pre>
                          </div>
                        )}

                        {msg.table && (
                          <div className="rounded-lg border border-brand-border overflow-hidden bg-brand-bg shadow-md">
                            <div className="px-3 py-2 border-b border-brand-border bg-brand-border-muted flex items-center justify-between">
                              <span className="text-[9px] font-bold text-brand-text uppercase tracking-wider flex items-center gap-1.5">
                                <Table2 className="h-3 w-3 text-brand-accent" /> Query Output Table
                              </span>
                              <span className="text-[9px] text-brand-textMuted">{msg.table.length} rows returned</span>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse text-[10px] sm:text-xs">
                                <thead>
                                  <tr className="border-b border-brand-border/80 bg-brand-bg">
                                    {Object.keys(msg.table[0]).map((key) => (
                                      <th key={key} className="p-2 font-semibold text-brand-textMuted">{key}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {msg.table.map((row, rIdx) => (
                                    <tr key={rIdx} className="border-b border-brand-border/40 last:border-0 hover:bg-brand-border-muted transition-colors">
                                      {Object.values(row).map((val: any, cIdx) => (
                                        <td key={cIdx} className="p-2 font-medium text-brand-textMuted">{val}</td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {isTyping && (
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-brand-accent to-brand-accentViolet flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0 select-none">
                    AI
                  </div>
                  <div className="bg-brand-bg border border-brand-border px-4 py-2.5 rounded-2xl rounded-tl-none flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-accent animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-accent animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-accent animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={onSubmit} className="p-3 sm:p-4 border-t border-brand-border bg-brand-border-muted/30 flex gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask a question about your database in plain English..."
                className="flex-1 bg-brand-input border border-brand-border rounded-lg px-3.5 py-2 text-xs text-brand-text focus:outline-none focus:border-brand-accent placeholder-brand-textMuted/45"
              />
              <Button type="submit" size="sm" variant="primary" className="px-3.5 min-h-[36px]">
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
