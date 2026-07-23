'use strict';

'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Database,
  Sparkles,
  Send,
  MessageSquare,
  Copy,
  Check,
  AlertTriangle,
  ChevronUp,
  ChevronDown,
  Info,
  Menu,
  X,
  LayoutGrid,
  Mic,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';
import { DashboardSidebar, type Dataset } from '@/components/DashboardSidebar';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  getDatasets,
  getDatasetSchema,
  sendChatMessage,
  confirmQuery,
  type ConversationTurn,
  type DatasetSchema,
  type ChatResponse,
} from '@/lib/api';

// ─── Message shape ────────────────────────────────────────────────────────────

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  /** Text shown in the message bubble (user text or AI answer) */
  answer?: string;
  /** Generated SQL/NoSQL query */
  query?: string;
  query_type?: string;
  results?: Array<Record<string, any>>;
  row_count?: number;
  /** True while the destructive confirmation card is active */
  isPendingDestructive?: boolean;
  /** Token needed to confirm destructive query */
  confirmation_token?: string;
  /** True after user cancelled or we already confirmed */
  isCancelled?: boolean;
  /** Clarification needed */
  needs_clarification?: boolean;
  /** True while a confirmation call is in-flight */
  isConfirming?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ChatPage() {
  return (
    <ProtectedRoute>
      <ChatPageContent />
    </ProtectedRoute>
  );
}

function ChatPageContent() {
  const params = useParams();
  const router = useRouter();

  const datasetId = (params?.datasetId as string) || '';

  // Dataset resolution
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [currentDataset, setCurrentDataset] = useState<Dataset | null>(null);
  const [isLoadingDataset, setIsLoadingDataset] = useState(true);

  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationHistory, setConversationHistory] = useState<ConversationTurn[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Schema state
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [schema, setSchema] = useState<DatasetSchema | null>(null);
  const [isLoadingSchema, setIsLoadingSchema] = useState(false);
  const [schemaError, setSchemaError] = useState('');
  const schemaLoadedRef = useRef(false);

  // UI state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [chatError, setChatError] = useState('');

  // Mouse position tracking for cursor glow
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ─── Load dataset list on mount ────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const raw = await getDatasets();
        // Map ApiDataset → Dataset (sidebar shape)
        const mapped: Dataset[] = raw.map(d => ({
          id: d.dataset_id,
          name: d.dataset_name,
          type: d.db_type,
          format: d.db_type.toLowerCase(),
          status: d.status === 'ready' ? 'ready' : d.status === 'failed' ? 'failed' : 'processing',
          createdAt: d.created_at,
        }));
        setDatasets(mapped);

        const found = mapped.find(d => d.id === datasetId);
        if (!found) {
          router.push('/dashboard');
          return;
        }
        setCurrentDataset(found);
      } catch {
        router.push('/dashboard');
      } finally {
        setIsLoadingDataset(false);
      }
    })();
  }, [datasetId, router]);

  // Autoscroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Mouse move for cursor glow
  useEffect(() => {
    const mediaQuery = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mediaQuery.matches);
    const mediaListener = (e: MediaQueryListEvent) => setIsTouchDevice(e.matches);
    mediaQuery.addEventListener('change', mediaListener);

    if (mediaQuery.matches) {
      return () => mediaQuery.removeEventListener('change', mediaListener);
    }

    const handleGlobalMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleGlobalMouseMove);

    return () => {
      mediaQuery.removeEventListener('change', mediaListener);
      window.removeEventListener('mousemove', handleGlobalMouseMove);
    };
  }, []);

  if (isLoadingDataset || !currentDataset) {
    return null; // prevents flash before redirect
  }

  // ─── Schema loading ────────────────────────────────────────────────────────

  const openSchemaDrawer = async () => {
    setSchemaOpen(true);
    if (schemaLoadedRef.current) return; // already loaded

    setIsLoadingSchema(true);
    setSchemaError('');
    try {
      const data = await getDatasetSchema(datasetId);
      setSchema(data);
      schemaLoadedRef.current = true;
    } catch (err: any) {
      setSchemaError(err?.message ?? 'Failed to load schema');
    } finally {
      setIsLoadingSchema(false);
    }
  };

  // ─── Send chat message ─────────────────────────────────────────────────────

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isTyping) return;

    const userText = inputValue.trim();
    setInputValue('');
    setChatError('');

    // 1. Add user message to display
    const userMsgId = `msg-${Date.now()}`;
    const userMsg: Message = { id: userMsgId, sender: 'user', answer: userText };
    setMessages(prev => [...prev, userMsg]);
    setIsTyping(true);

    // 2. Build conversation history for the request (last 10 turns max)
    const updatedHistory: ConversationTurn[] = [
      ...conversationHistory,
      { role: 'user', content: userText },
    ].slice(-10);

    try {
      const response: ChatResponse = await sendChatMessage(datasetId, userText, updatedHistory);

      const aiMsgId = `msg-${Date.now() + 1}`;

      if (response.needs_clarification) {
        // Clarification variant
        const aiMsg: Message = {
          id: aiMsgId,
          sender: 'assistant',
          answer: response.clarification_question ?? response.answer ?? 'Could you clarify your question?',
          needs_clarification: true,
        };
        setMessages(prev => [...prev, aiMsg]);
        // Don't append assistant response to history yet — wait for clarification
        setConversationHistory(updatedHistory);
      } else if (response.requires_confirmation && response.confirmation_token) {
        // Destructive query requiring confirmation
        const aiMsg: Message = {
          id: aiMsgId,
          sender: 'assistant',
          answer: response.answer ?? 'This operation is destructive and will modify the database. Please review the query below and confirm execution.',
          query: response.query,
          query_type: response.query_type,
          isPendingDestructive: true,
          confirmation_token: response.confirmation_token,
        };
        setMessages(prev => [...prev, aiMsg]);
        // Update history with assistant answer
        setConversationHistory([
          ...updatedHistory,
          { role: 'assistant', content: aiMsg.answer! },
        ].slice(-10));
      } else {
        // Standard response
        const aiMsg: Message = {
          id: aiMsgId,
          sender: 'assistant',
          answer: response.answer,
          query: response.query,
          query_type: response.query_type,
          results: response.results,
          row_count: response.row_count,
        };
        setMessages(prev => [...prev, aiMsg]);
        // Update history
        setConversationHistory([
          ...updatedHistory,
          { role: 'assistant', content: response.answer ?? '' },
        ].slice(-10));
      }
    } catch (err: any) {
      const errText = err?.message ?? 'Something went wrong. Please try again.';
      setChatError(errText);
      // Remove the user message or leave it; we'll show the error banner instead
    } finally {
      setIsTyping(false);
    }
  };

  // ─── Copy SQL helper ───────────────────────────────────────────────────────

  const copyQuery = (sql: string, msgId: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ─── Destructive confirm / cancel ──────────────────────────────────────────

  const handleConfirmDestructive = async (msgId: string, token: string) => {
    // Mark as confirming
    setMessages(prev =>
      prev.map(msg => msg.id === msgId ? { ...msg, isConfirming: true } : msg)
    );

    try {
      const result = await confirmQuery(datasetId, token);
      setMessages(prev =>
        prev.map(msg => {
          if (msg.id === msgId) {
            return {
              ...msg,
              isPendingDestructive: false,
              isConfirming: false,
              answer: result.answer ?? 'Query executed successfully.',
              query: result.query ?? msg.query,
              results: result.results,
              row_count: result.row_count,
            };
          }
          return msg;
        })
      );
    } catch (err: any) {
      setMessages(prev =>
        prev.map(msg => {
          if (msg.id === msgId) {
            return {
              ...msg,
              isPendingDestructive: false,
              isConfirming: false,
              isCancelled: true,
              answer: err?.message ?? 'Confirmation failed. The query was not executed.',
            };
          }
          return msg;
        })
      );
    }
  };

  const handleCancelDestructive = (msgId: string) => {
    setMessages(prev =>
      prev.map(msg => {
        if (msg.id === msgId) {
          return {
            ...msg,
            isPendingDestructive: false,
            isCancelled: true,
            answer: 'Transaction aborted. No query was executed on the database.',
          };
        }
        return msg;
      })
    );
  };

  // ─── Voice recording (client-side only) ───────────────────────────────────

  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
    } else {
      setIsRecording(true);
      setTimeout(() => {
        setIsRecording(curr => {
          if (curr) {
            setInputValue('List products with stock levels under 50 and supplier info.');
            return false;
          }
          return curr;
        });
      }, 3000);
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col min-h-screen bg-brand-bg text-brand-text relative overflow-hidden h-screen">
      {/* Top Navbar */}
      <Navbar pageType="login" />

      {/* GPU-Accelerated Cursor Glow Spotlight */}
      {!isTouchDevice && (
        <div
          id="cursor-glow"
          className="cursor-glow fixed top-0 left-0 w-[450px] h-[450px] rounded-full pointer-events-none z-0 transition-transform duration-150 ease-out"
          style={{
            transform: `translate3d(${mousePos.x - 225}px, ${mousePos.y - 225}px, 0)`,
          }}
        />
      )}

      <div className="flex-1 flex overflow-hidden relative">

        {/* Desktop Sidebar (hidden on mobile) */}
        <div className="hidden lg:block h-full">
          <DashboardSidebar activeDatasetId={datasetId} />
        </div>

        {/* Mobile Sidebar overlay/drawer */}
        {mobileSidebarOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <div className="relative flex flex-col w-72 h-full bg-brand-bg animate-slideFade z-10 border-r border-brand-border">
              <div className="absolute top-4 right-4 z-20">
                <button
                  onClick={() => setMobileSidebarOpen(false)}
                  className="p-1.5 rounded-lg border border-brand-border bg-brand-card text-brand-textMuted hover:text-brand-text focus:outline-none"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <DashboardSidebar
                activeDatasetId={datasetId}
                onCloseMobile={() => setMobileSidebarOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Schema Toggle Drawer Overlay */}
        {schemaOpen && (
          <div className="fixed inset-0 z-40 flex justify-end">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setSchemaOpen(false)}
            />
            <div className="relative w-80 sm:w-96 bg-brand-card/95 border-l border-brand-border h-full z-10 p-6 flex flex-col overflow-y-auto animate-slideFade shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-brand-borderMuted mb-6 select-none">
                <div className="flex items-center gap-2">
                  <Database className="h-4.5 w-4.5 text-brand-accent" />
                  <h4 className="text-sm font-bold">Workspace Schema</h4>
                </div>
                <button
                  onClick={() => setSchemaOpen(false)}
                  className="p-1 rounded-lg border border-brand-border hover:bg-brand-input text-brand-textMuted hover:text-brand-text transition-all"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="text-left space-y-4 flex-1">
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-brand-text/70 dark:text-brand-textMuted select-none block mb-1">Active Dataset</span>
                  <span className="text-xs font-extrabold text-brand-text dark:text-white bg-brand-accent/10 text-brand-accent px-2 py-1 rounded-md">{currentDataset.name}</span>
                </div>

                {isLoadingSchema ? (
                  <div className="flex items-center gap-2 text-brand-textMuted text-xs py-6 justify-center">
                    <Loader2 className="h-4 w-4 animate-spin text-brand-accent" />
                    Loading schema...
                  </div>
                ) : schemaError ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2 text-red-400 text-xs">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{schemaError}</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        schemaLoadedRef.current = false;
                        openSchemaDrawer();
                      }}
                      className="flex items-center gap-1.5 text-[10px]"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry
                    </Button>
                  </div>
                ) : schema ? (
                  <div>
                    <span className="text-[10px] uppercase font-extrabold text-brand-text/70 dark:text-brand-textMuted select-none block mb-3">
                      Tables &amp; Columns
                    </span>
                    <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
                      {schema.tables.map((table, ti) => (
                        <div key={ti} className="border border-brand-border/60 bg-brand-card dark:bg-brand-bg rounded-xl overflow-hidden shadow-sm">
                          <div className="px-3 py-2 bg-brand-input/50 border-b border-brand-border/40 flex items-center gap-2">
                            <Database className="h-3.5 w-3.5 text-brand-accent" />
                            <span className="text-xs font-bold text-brand-text">{table.name}</span>
                          </div>
                          <div className="p-2 space-y-1">
                            {table.columns.map((col, ci) => (
                              <div key={ci} className="flex items-center justify-between text-xs py-1 border-b border-brand-border/30 last:border-b-0">
                                <div className="flex items-center gap-1.5">
                                  {col.primary_key && (
                                    <span className="text-[8px] bg-brand-accent/20 text-brand-accent px-1 rounded font-bold uppercase">PK</span>
                                  )}
                                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">{col.name}</span>
                                </div>
                                <span className="text-[10px] font-bold text-slate-600 dark:text-brand-textMuted bg-slate-100 dark:bg-transparent px-1.5 py-0.5 rounded">
                                  {col.type}
                                  {col.nullable === false && <span className="text-red-400 ml-0.5">*</span>}
                                </span>
                              </div>
                            ))}
                            {table.foreign_keys && table.foreign_keys.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-brand-border/30">
                                <span className="text-[9px] font-bold text-brand-textMuted uppercase mb-1 block">Foreign Keys</span>
                                {table.foreign_keys.map((fk, fi) => (
                                  <div key={fi} className="text-[10px] text-brand-textMuted font-mono leading-relaxed flex items-center gap-1">
                                    <span className="text-indigo-400">{fk.column}</span>
                                    <span className="text-brand-textMuted/50">→</span>
                                    <span className="text-emerald-400">{fk.references_table}.{fk.references_column}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-brand-textMuted italic">No schema information available.</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Central Chat Interface Area */}
        <div className="flex-1 flex flex-col h-full bg-brand-bg relative z-10">

          {/* Top Header Panel */}
          <header className="h-16 border-b border-brand-border/60 bg-brand-card/35 backdrop-blur-md px-4 flex items-center justify-between shrink-0 select-none">
            <div className="flex items-center gap-3 overflow-hidden">
              {/* Mobile hamburger sidebar button */}
              <button
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-brand-border bg-brand-card text-brand-textMuted hover:text-brand-text focus:outline-none"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="flex items-center gap-2 overflow-hidden text-left">
                <span className="text-sm font-extrabold truncate text-brand-text">
                  {currentDataset.name}
                </span>
                <Badge variant="outline" className="text-[9px] font-semibold px-2 py-0 border-brand-accent/20 text-brand-accent uppercase shrink-0">
                  {currentDataset.format}
                </Badge>
              </div>
            </div>

            <Button
              onClick={openSchemaDrawer}
              variant="secondary"
              size="sm"
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5"
            >
              <LayoutGrid className="h-4 w-4 text-brand-accent" />
              <span className="hidden sm:inline">View Schema</span>
            </Button>
          </header>

          {/* Chat Messages Log */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">

            {/* Empty state */}
            {messages.length === 0 && !isTyping && (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-3">
                <div className="h-14 w-14 rounded-full bg-brand-accent/10 border border-brand-accent/20 flex items-center justify-center">
                  <Sparkles className="h-7 w-7 text-brand-accent opacity-60" />
                </div>
                <h3 className="text-sm font-bold text-brand-text">Start a conversation</h3>
                <p className="text-xs text-brand-textMuted max-w-sm leading-relaxed">
                  Ask a question about <span className="font-semibold text-brand-text">{currentDataset.name}</span> in plain English. For example: "Show me the top 5 records by value" or "How many rows are in each table?"
                </p>
              </div>
            )}

            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              if (isUser) {
                return (
                  <div key={msg.id} className="flex items-start justify-end gap-2.5">
                    <div className="max-w-[85%] sm:max-w-[70%] bg-brand-accent text-white px-4 py-2.5 rounded-2xl rounded-tr-none text-xs sm:text-sm font-normal shadow-[0_4px_12px_rgba(99,102,241,0.15)] leading-relaxed text-left">
                      {msg.answer}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start justify-start gap-2.5">
                  <div className="max-w-[95%] sm:max-w-[85%] w-full">
                    <Card className="border-brand-border bg-brand-card/90 dark:bg-brand-card/95 backdrop-blur-md rounded-2xl overflow-hidden shadow-md">

                      {/* Message answer body */}
                      <CardContent className="p-4 sm:p-5 text-left">
                        <p className={`text-xs sm:text-sm leading-relaxed ${msg.isCancelled ? 'text-brand-textMuted italic' : 'text-brand-text'}`}>
                          {msg.answer}
                        </p>
                      </CardContent>

                      {/* Destructive warning confirmation card */}
                      {msg.isPendingDestructive && !msg.isCancelled && (
                        <div className="px-4 pb-4 select-none">
                          <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/[0.03] dark:bg-red-500/[0.02] flex flex-col gap-3 text-left">
                            <div className="flex items-center gap-2 text-red-500 dark:text-red-400 font-bold text-xs uppercase tracking-wide">
                              <AlertTriangle className="h-4 w-4" />
                              Destructive Query Warning
                            </div>
                            {msg.query && (
                              <div className="bg-[#0A0C11]/90 rounded-lg p-3 font-mono text-[10px] text-gray-300 dark:text-brand-textMuted border border-brand-border/60">
                                <code>{msg.query}</code>
                              </div>
                            )}
                            <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                              Are you sure you want to execute this operation? This will modify or delete rows permanently.
                            </p>
                            <div className="flex items-center gap-3 pt-1">
                              <Button
                                onClick={() => handleConfirmDestructive(msg.id, msg.confirmation_token!)}
                                variant="primary"
                                size="sm"
                                isLoading={msg.isConfirming}
                                disabled={msg.isConfirming}
                                className="bg-gradient-to-r from-red-500 to-rose-600 border-transparent hover:brightness-110 shadow-sm"
                              >
                                Confirm &amp; Execute
                              </Button>
                              <Button
                                onClick={() => handleCancelDestructive(msg.id)}
                                variant="secondary"
                                size="sm"
                                disabled={msg.isConfirming}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Tabbed SQL + Results (non-destructive or post-confirm) */}
                      {(msg.query || msg.results) && !msg.isPendingDestructive && (
                        <TabbedResponse
                          msgId={msg.id}
                          sql={msg.query || ''}
                          results={msg.results || []}
                          rowCount={msg.row_count}
                          copied={copiedId === msg.id}
                          onCopy={() => copyQuery(msg.query || '', msg.id)}
                        />
                      )}
                    </Card>
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {isTyping && (
              <div className="flex items-start justify-start gap-2.5">
                <div className="bg-brand-card/90 border border-brand-border rounded-2xl px-4 py-3 flex items-center gap-1.5 shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-accent animate-bounce" style={{ animationDelay: '0s' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-accent animate-bounce" style={{ animationDelay: '0.2s' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-accent animate-bounce" style={{ animationDelay: '0.4s' }} />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Message Input Panel */}
          <div className="border-t border-brand-border bg-brand-card/80 backdrop-blur-md select-none shrink-0">
            {/* Chat error banner */}
            {chatError && (
              <div className="px-4 pt-3">
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400 text-xs font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="flex-1">{chatError}</span>
                  <button onClick={() => setChatError('')} className="focus:outline-none hover:opacity-70">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
            <form onSubmit={handleSend} className="p-4 max-w-4xl mx-auto flex items-center gap-2">
              <Input
                placeholder={isRecording ? 'Listening to audio query...' : 'Ask a question about your data...'}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="rounded-full flex-1 px-5 min-h-[44px] bg-brand-input focus:scale-100 placeholder-brand-textMuted/45 text-sm"
                disabled={isTyping || isRecording}
              />

              {/* Record Audio Button */}
              <Button
                type="button"
                onClick={toggleRecording}
                variant={isRecording ? 'primary' : 'secondary'}
                className={`rounded-full w-11 h-11 shrink-0 p-0 flex items-center justify-center transition-all ${
                  isRecording
                    ? 'bg-red-500 hover:bg-red-600 border-transparent animate-pulse text-white shadow-lg shadow-red-500/20'
                    : 'bg-brand-input hover:bg-brand-border text-brand-textMuted hover:text-brand-text border border-brand-border'
                }`}
                disabled={isTyping}
                title={isRecording ? 'Stop Recording' : 'Record Audio Query'}
              >
                <Mic className="h-4.5 w-4.5" />
              </Button>

              <Button
                type="submit"
                variant="primary"
                className="rounded-full w-11 h-11 shrink-0 p-0 flex items-center justify-center bg-gradient-to-r from-brand-accent to-brand-accentViolet border-transparent hover:brightness-110 shadow-lg shadow-brand-accent/20"
                disabled={!inputValue.trim() || isTyping || isRecording}
              >
                <Send className="h-4 w-4 text-white" />
              </Button>
            </form>
          </div>

        </div>

      </div>
    </div>
  );
}

// ─── TabbedResponse sub-component ─────────────────────────────────────────────

interface TabbedResponseProps {
  msgId: string;
  sql: string;
  results: Array<Record<string, any>>;
  rowCount?: number;
  copied: boolean;
  onCopy: () => void;
}

function TabbedResponse({ msgId, sql, results, rowCount, copied, onCopy }: TabbedResponseProps) {
  const [activeTab, setActiveTab] = useState<'query' | 'results'>(sql ? 'query' : 'results');

  const displayCount = rowCount ?? results.length;

  return (
    <div className="border-t border-brand-borderMuted select-none bg-brand-bg/25">
      {/* Tab Triggers */}
      <div className="flex border-b border-brand-borderMuted text-xs font-semibold">
        {sql && (
          <button
            onClick={() => setActiveTab('query')}
            className={`flex-1 sm:flex-initial px-4 py-2.5 border-b-2 text-center transition-all ${
              activeTab === 'query'
                ? 'border-brand-accent text-brand-accent bg-brand-accent/[0.02]'
                : 'border-transparent text-brand-textMuted hover:text-brand-text'
            }`}
          >
            SQL Query
          </button>
        )}
        {results && results.length > 0 && (
          <button
            onClick={() => setActiveTab('results')}
            className={`flex-1 sm:flex-initial px-4 py-2.5 border-b-2 text-center transition-all ${
              activeTab === 'results'
                ? 'border-brand-accent text-brand-accent bg-brand-accent/[0.02]'
                : 'border-transparent text-brand-textMuted hover:text-brand-text'
            }`}
          >
            Data Results ({displayCount})
          </button>
        )}
      </div>

      {/* Tab Contents */}
      <div className="p-4 sm:p-5 text-left text-xs sm:text-sm">

        {activeTab === 'query' && sql && (
          <div className="space-y-3">
            <div className="relative">
              <pre className="bg-[#0A0C11]/90 rounded-xl p-4 font-mono text-[10.5px] sm:text-xs text-gray-200 dark:text-brand-textMuted overflow-x-auto leading-relaxed border border-brand-border/60">
                <code>{sql}</code>
              </pre>
              <button
                onClick={onCopy}
                className="absolute right-3 top-3 p-1.5 rounded-lg border border-brand-border bg-brand-card hover:bg-brand-input text-brand-textMuted hover:text-brand-text transition-all focus:outline-none"
                title="Copy SQL Query"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'results' && results && (
          <ResultsTable data={results} />
        )}
      </div>
    </div>
  );
}

// ─── ResultsTable sub-component ───────────────────────────────────────────────

function ResultsTable({ data }: { data: Array<Record<string, any>> }) {
  if (data.length === 0) {
    return (
      <div className="text-center py-6 text-xs text-brand-textMuted italic select-none">
        No records returned.
      </div>
    );
  }

  const columns = Object.keys(data[0]);

  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const handleSort = (column: string) => {
    if (sortKey === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(column);
      setSortOrder('asc');
    }
  };

  const sortedData = React.useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const aVal = a[sortKey];
      const bVal = b[sortKey];
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
      }
      return sortOrder === 'asc'
        ? String(aVal).localeCompare(String(bVal))
        : String(bVal).localeCompare(String(aVal));
    });
  }, [data, sortKey, sortOrder]);

  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 3;
  const totalPages = Math.ceil(sortedData.length / rowsPerPage);
  const paginatedData = sortedData.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  const formatCell = (val: any) => {
    if (val === null || val === undefined) return '—';
    if (typeof val === 'number') {
      if (val > 1000) {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
      }
      return val.toString();
    }
    return String(val);
  };

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto border border-brand-border bg-brand-input/20 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-brand-input border-b border-brand-border/60 select-none">
              {columns.map((column) => (
                <th
                  key={column}
                  onClick={() => handleSort(column)}
                  className="px-4 py-3 font-bold text-[11px] text-brand-textMuted uppercase tracking-wider cursor-pointer hover:bg-brand-card hover:text-brand-text transition-all"
                >
                  <div className="flex items-center gap-1.5">
                    {column}
                    {sortKey === column ? (
                      sortOrder === 'asc' ? <ChevronUp className="h-3 w-3 text-brand-accent" /> : <ChevronDown className="h-3 w-3 text-brand-accent" />
                    ) : (
                      <div className="h-3 w-3 opacity-0" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginatedData.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="border-b border-brand-borderMuted/30 last:border-b-0 hover:bg-brand-accent/[0.01] transition-all odd:bg-brand-card/20 even:bg-transparent"
              >
                {columns.map((column) => (
                  <td key={column} className="px-4 py-3 font-mono font-medium text-brand-text/90">
                    {formatCell(row[column])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs font-semibold px-1 select-none">
          <span className="text-brand-textMuted">
            Page {currentPage} of {totalPages} ({sortedData.length} records)
          </span>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              variant="outline"
              size="sm"
              className="py-1 px-2.5 rounded-lg text-[10px] min-h-[30px] font-bold"
            >
              Previous
            </Button>
            <Button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              variant="outline"
              size="sm"
              className="py-1 px-2.5 rounded-lg text-[10px] min-h-[30px] font-bold"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
