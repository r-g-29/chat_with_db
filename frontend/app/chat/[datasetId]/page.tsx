'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Database,
  Sparkles,
  Send,
  ChevronLeft,
  Copy,
  Check,
  AlertTriangle,
  ChevronUp,
  ChevronDown,
  Info,
  Menu,
  X,
  LayoutGrid,
  Mic
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';
import { DashboardSidebar, Dataset } from '@/components/DashboardSidebar';
import {
  getDatasets,
  getDatasetSchema,
  sendChatMessage,
  confirmQuery,
  getChatHistory,
} from '@/lib/api';

interface SchemaColumn {
  name: string;
  type: string;
  primary_key?: boolean;
}

interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  answer?: string;
  query?: string;
  query_type?: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE';
  results?: Array<Record<string, any>> | null;
  row_count?: number | null;
  isPendingDestructive?: boolean;
  isCancelled?: boolean;
  confirmationToken?: string | null;
}

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();

  const datasetId = (params?.datasetId as string) || '';

  const [currentDataset, setCurrentDataset] = useState<Dataset | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [messages, setMessages] = useState<Message[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [chatError, setChatError] = useState('');

  const [schemaOpen, setSchemaOpen] = useState(false);
  const [schemaTables, setSchemaTables] = useState<SchemaTable[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaError, setSchemaError] = useState('');

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Resolve the active dataset from the real backend
  useEffect(() => {
    let cancelled = false;

    async function loadDataset() {
      try {
        const response = await getDatasets();
        const allDatasets = response.datasets || [];
        const found = allDatasets.find((d: any) => d.dataset_id === datasetId);

        if (!found) {
          router.push('/dashboard');
          return;
        }

        if (!cancelled) {
          setCurrentDataset({
            id: found.dataset_id,
            name: found.dataset_name,
            format: found.db_type,
            status: found.status,
          } as unknown as Dataset);
          setIsLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          router.push('/dashboard');
        }
      }
    }

    if (datasetId) {
      loadDataset();
    }

    return () => {
      cancelled = true;
    };
  }, [datasetId, router]);

  // Load real chat history on mount
  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      setHistoryLoading(true);
      try {
        const history = await getChatHistory(datasetId);
        if (!cancelled && history?.messages) {
          const mapped: Message[] = history.messages.map((m: any, idx: number) => {
            if (m.role === 'user') {
              return {
                id: `hist-user-${idx}`,
                sender: 'user',
                answer: m.content,
              };
            }
            // Assistant messages may store structured content as JSON string or object
            let parsed: any = m.content;
            if (typeof parsed === 'string') {
              try {
                parsed = JSON.parse(parsed);
              } catch {
                parsed = { answer: m.content };
              }
            }
            return {
              id: `hist-assistant-${idx}`,
              sender: 'assistant',
              answer: parsed.answer,
              query: parsed.query,
              query_type: parsed.query_type,
              results: parsed.results,
              row_count: parsed.row_count,
            };
          });
          setMessages(mapped);
        }
      } catch (err) {
        // History endpoint may not exist yet — fail silently, start with empty chat
        if (!cancelled) setMessages([]);
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    }

    if (datasetId) {
      loadHistory();
    }

    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  // Autoscroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Cursor glow / touch device detection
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

  if (isLoading || !currentDataset) {
    return null; // prevents flash before redirect
  }

  // Open schema drawer and fetch the REAL schema
  const openSchema = async () => {
    setSchemaOpen(true);
    setSchemaLoading(true);
    setSchemaError('');
    try {
      const schema = await getDatasetSchema(datasetId);
      setSchemaTables(schema?.tables || []);
    } catch (err: any) {
      setSchemaError(err?.message || 'Failed to load schema.');
    } finally {
      setSchemaLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isTyping) return;

    const userText = inputValue;
    setInputValue('');
    setChatError('');

    const userMsgId = `msg-${Date.now()}`;
    const userMsg: Message = {
      id: userMsgId,
      sender: 'user',
      answer: userText,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    try {
      const response = await sendChatMessage(datasetId, userText);
      setIsTyping(false);

      const aiMsg: Message = {
        id: `msg-${Date.now() + 1}`,
        sender: 'assistant',
        answer: response.answer,
        query: response.query,
        query_type: response.query_type,
        results: response.results,
        row_count: response.row_count,
        isPendingDestructive: response.requires_confirmation,
        confirmationToken: response.confirmation_token,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      setIsTyping(false);
      setChatError(err?.message || 'Something went wrong. Please try again.');
    }
  };

  const copyQuery = (sql: string, msgId: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleConfirmDestructive = async (msgId: string, confirmationToken: string | null | undefined) => {
    if (!confirmationToken) return;

    try {
      const response = await confirmQuery(datasetId, confirmationToken);
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id === msgId) {
            return {
              ...msg,
              isPendingDestructive: false,
              answer: response.answer,
              results: response.results,
              row_count: response.row_count,
            };
          }
          return msg;
        })
      );
    } catch (err: any) {
      setChatError(err?.message || 'Failed to execute the confirmed query.');
    }
  };

  const handleCancelDestructive = (msgId: string) => {
    setMessages((prev) =>
      prev.map((msg) => {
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

  const toggleRecording = () => {
    setIsRecording((prev) => !prev);
    // Voice-to-text capture is not yet implemented against a real service.
    // Hook this up to a real speech-to-text API when available.
  };

  return (
    <div className="flex flex-col min-h-screen bg-brand-bg text-brand-text relative overflow-hidden h-screen">
      <Navbar pageType="login" />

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

        {/* Desktop Sidebar */}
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

        {/* Schema Drawer — real data */}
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

              <div className="text-left space-y-4">
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-brand-text/70 dark:text-brand-textMuted select-none block mb-1">Active Dataset</span>
                  <span className="text-xs font-extrabold text-brand-text dark:text-white bg-brand-accent/10 text-brand-accent px-2 py-1 rounded-md">{currentDataset.name}</span>
                </div>

                {schemaLoading && (
                  <div className="text-xs text-brand-textMuted italic py-4">Loading schema...</div>
                )}

                {schemaError && (
                  <div className="text-xs text-red-400 italic py-2">{schemaError}</div>
                )}

                {!schemaLoading && !schemaError && schemaTables.length === 0 && (
                  <div className="text-xs text-brand-textMuted italic py-4">No tables found for this dataset.</div>
                )}

                {!schemaLoading && schemaTables.map((table) => (
                  <div key={table.name}>
                    <span className="text-[10px] uppercase font-extrabold text-brand-text/70 dark:text-brand-textMuted select-none block mb-3">
                      {table.name}
                    </span>
                    <div className="space-y-2 border border-brand-border/60 bg-brand-card dark:bg-brand-bg rounded-xl p-3 max-h-[300px] overflow-y-auto shadow-sm mb-4">
                      {table.columns.map((col) => (
                        <div key={col.name} className="flex items-center justify-between text-xs py-1.5 border-b border-brand-border dark:border-brand-borderMuted/30 last:border-b-0">
                          <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                            {col.name}
                            {col.primary_key && <span className="ml-1 text-brand-accent">PK</span>}
                          </span>
                          <span className="text-[10px] font-bold text-slate-600 dark:text-brand-textMuted bg-slate-100 dark:bg-transparent px-1.5 py-0.5 rounded">{col.type}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Central Chat Interface Area */}
        <div className="flex-1 flex flex-col h-full bg-brand-bg relative z-10">

          <header className="h-16 border-b border-brand-border/60 bg-brand-card/35 backdrop-blur-md px-4 flex items-center justify-between shrink-0 select-none">
            <div className="flex items-center gap-3 overflow-hidden">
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
              onClick={openSchema}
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

            {historyLoading && (
              <div className="h-full flex items-center justify-center text-xs text-brand-textMuted italic">
                Loading conversation...
              </div>
            )}

            {!historyLoading && messages.length === 0 && !isTyping && (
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

            {!historyLoading && messages.map((msg) => {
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

                      <CardContent className="p-4 sm:p-5 text-left">
                        <p className="text-xs sm:text-sm leading-relaxed text-brand-text">
                          {msg.answer}
                        </p>
                      </CardContent>

                      {msg.isPendingDestructive && !msg.isCancelled && (
                        <div className="px-4 pb-4 select-none">
                          <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/[0.03] dark:bg-red-500/[0.02] flex flex-col gap-3 text-left">
                            <div className="flex items-center gap-2 text-red-500 dark:text-red-400 font-bold text-xs uppercase tracking-wide">
                              <AlertTriangle className="h-4 w-4" />
                              Destructive Query warning
                            </div>
                            <div className="bg-[#0A0C11]/90 rounded-lg p-3 font-mono text-[10px] text-gray-300 dark:text-brand-textMuted border border-brand-border/60">
                              <code>{msg.query}</code>
                            </div>
                            <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                              Are you sure you want to execute this operation? This will modify or delete rows permanently.
                            </p>
                            <div className="flex items-center gap-3 pt-1">
                              <Button
                                onClick={() => handleConfirmDestructive(msg.id, msg.confirmationToken)}
                                variant="primary"
                                size="sm"
                                className="bg-gradient-to-r from-red-500 to-rose-600 border-transparent hover:brightness-110 shadow-sm"
                              >
                                Confirm & Execute
                              </Button>
                              <Button
                                onClick={() => handleCancelDestructive(msg.id)}
                                variant="secondary"
                                size="sm"
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {(msg.query || msg.results) && !msg.isPendingDestructive && (
                        <TabbedResponse
                          msgId={msg.id}
                          sql={msg.query || ''}
                          results={msg.results || []}
                          copied={copiedId === msg.id}
                          onCopy={() => copyQuery(msg.query || '', msg.id)}
                        />
                      )}

                    </Card>
                  </div>
                </div>
              );
            })}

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
                placeholder={isRecording ? "Listening to audio query..." : "Ask a question about your data..."}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="rounded-full flex-1 px-5 min-h-[44px] bg-brand-input focus:scale-100 placeholder-brand-textMuted/45 text-sm"
                disabled={isTyping || isRecording}
              />

              <Button
                type="button"
                onClick={toggleRecording}
                variant={isRecording ? "primary" : "secondary"}
                className={`rounded-full w-11 h-11 shrink-0 p-0 flex items-center justify-center transition-all ${
                  isRecording
                    ? 'bg-red-500 hover:bg-red-600 border-transparent animate-pulse text-white shadow-lg shadow-red-500/20'
                    : 'bg-brand-input hover:bg-brand-border text-brand-textMuted hover:text-brand-text border border-brand-border'
                }`}
                disabled={isTyping}
                title={isRecording ? "Stop Recording" : "Record Audio Query"}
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

// Inline component managing active tab states inside AI Response cards
interface TabbedResponseProps {
  msgId: string;
  sql: string;
  results: Array<Record<string, any>>;
  copied: boolean;
  onCopy: () => void;
}

function TabbedResponse({ msgId, sql, results, copied, onCopy }: TabbedResponseProps) {
  const [activeTab, setActiveTab] = useState<'answer' | 'query' | 'results'>('answer');

  return (
    <div className="border-t border-brand-borderMuted select-none bg-brand-bg/25">
      <div className="flex border-b border-brand-borderMuted text-xs font-semibold">
        <button
          onClick={() => setActiveTab('answer')}
          className={`flex-1 sm:flex-initial px-4 py-2.5 border-b-2 text-center transition-all ${
            activeTab === 'answer'
              ? 'border-brand-accent text-brand-accent bg-brand-accent/[0.02]'
              : 'border-transparent text-brand-textMuted hover:text-brand-text'
          }`}
        >
          Answer
        </button>
        {sql && (
          <button
            onClick={() => setActiveTab('query')}
            className={`flex-1 sm:flex-initial px-4 py-2.5 border-b-2 text-center transition-all ${
              activeTab === 'query'
                ? 'border-brand-accent text-brand-accent bg-brand-accent/[0.02]'
                : 'border-transparent text-brand-textMuted hover:text-brand-text'
            }`}
          >
            Query
          </button>
        )}
        {results && (
          <button
            onClick={() => setActiveTab('results')}
            className={`flex-1 sm:flex-initial px-4 py-2.5 border-b-2 text-center transition-all ${
              activeTab === 'results'
                ? 'border-brand-accent text-brand-accent bg-brand-accent/[0.02]'
                : 'border-transparent text-brand-textMuted hover:text-brand-text'
            }`}
          >
            Data Results ({results.length})
          </button>
        )}
      </div>

      <div className="p-4 sm:p-5 text-left text-xs sm:text-sm">
        {activeTab === 'answer' && (
          <div className="text-brand-textMuted leading-relaxed font-medium">
            <div className="flex items-start gap-2 bg-brand-accent/[0.03] border border-brand-accent/10 rounded-xl p-3 mb-2">
              <Info className="h-4.5 w-4.5 text-brand-accent shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                This is the natural language explanation of the query result returned by the assistant.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'query' && sql && (
          <div className="space-y-3">
            <div className="relative">
              <pre className="bg-[#0A0C11]/90 rounded-xl p-4 font-mono text-[10.5px] sm:text-xs text-gray-200 dark:text-brand-textMuted overflow-x-auto leading-relaxed border border-brand-border/60">
                <code>{sql}</code>
              </pre>
              <button
                onClick={onCopy}
                className="absolute right-3 top-3 p-1.5 rounded-lg border border-brand-border bg-brand-card hover:bg-brand-input text-brand-textMuted hover:text-brand-text transition-all focus:outline-none"
                title="Copy Query"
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

// Sub-component rendering data table with sorting and pagination
function ResultsTable({ data }: { data: Array<Record<string, any>> }) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 5;

  if (!data || data.length === 0) {
    return (
      <div className="text-center py-6 text-xs text-brand-textMuted italic select-none">
        No records returned.
      </div>
    );
  }

  const columns = Object.keys(data[0]);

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

  const totalPages = Math.ceil(sortedData.length / rowsPerPage);
  const paginatedData = sortedData.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  const formatCell = (val: any) => {
    if (val === null || val === undefined) return '—';
    if (typeof val === 'number') return val.toString();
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
