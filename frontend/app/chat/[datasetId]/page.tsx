'use strict';

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { 
  Database, 
  Sparkles, 
  Send, 
  MessageSquare, 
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
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';
import { DashboardSidebar, mockDatasets, Dataset } from '@/components/DashboardSidebar';
import { getAllUserDatasets, MOCK_CURRENT_USER } from '@/lib/mock-data';

// Seeded schemas for each dataset
const datasetSchemas: Record<string, Array<{ column: string; type: string }>> = {
  sales: [
    { column: 'id', type: 'SERIAL PRIMARY KEY' },
    { column: 'category', type: 'VARCHAR(100)' },
    { column: 'revenue', type: 'NUMERIC(12, 2)' },
    { column: 'status', type: 'VARCHAR(50)' },
    { column: 'created_at', type: 'TIMESTAMP' },
  ],
  users: [
    { column: 'id', type: 'SERIAL PRIMARY KEY' },
    { column: 'email', type: 'VARCHAR(255) UNIQUE' },
    { column: 'status', type: 'VARCHAR(50)' },
    { column: 'created_at', type: 'TIMESTAMP' },
  ],
  retention: [
    { column: 'cohort_month', type: 'VARCHAR(20) PRIMARY KEY' },
    { column: 'size', type: 'INTEGER' },
    { column: 'month1_rate', type: 'NUMERIC(5, 2)' },
    { column: 'month3_rate', type: 'NUMERIC(5, 2)' },
  ],
  inventory: [
    { column: 'id', type: 'SERIAL PRIMARY KEY' },
    { column: 'name', type: 'VARCHAR(255)' },
    { column: 'stock_qty', type: 'INTEGER' },
    { column: 'supplier_name', type: 'VARCHAR(150)' },
  ],
  fulfillment: [
    { column: 'order_id', type: 'VARCHAR(50) PRIMARY KEY' },
    { column: 'delay_hours', type: 'NUMERIC(6, 2)' },
    { column: 'carrier', type: 'VARCHAR(100)' },
    { column: 'shipped_at', type: 'TIMESTAMP' },
  ],
};

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  answer?: string;
  query?: string;
  query_type?: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE';
  results?: Array<Record<string, any>>;
  isPendingDestructive?: boolean;
  isCancelled?: boolean;
}

// Seeded Chat Log messages per dataset
const initialChatSeeds: Record<string, Message[]> = {
  sales: [
    {
      id: 'sales-1',
      sender: 'user',
      answer: 'Show me the top 3 product categories by revenue in Q2.'
    },
    {
      id: 'sales-2',
      sender: 'assistant',
      answer: 'Here are the top 3 product categories by revenue in Q2. Electronics led with $124.5k in sales across 1,420 orders, followed closely by Apparel.',
      query: "SELECT category, SUM(revenue) as total_rev\nFROM order_items\nJOIN products ON products.id = order_items.product_id\nWHERE order_items.created_at BETWEEN '2026-04-01' AND '2026-06-30'\nGROUP BY category\nORDER BY total_rev DESC\nLIMIT 3;",
      query_type: 'SELECT',
      results: [
        { Category: "Electronics", Orders: 1420, Revenue: 124500.00 },
        { Category: "Apparel & Shoes", Orders: 2890, Revenue: 89200.00 },
        { Category: "Home & Kitchen", Orders: 980, Revenue: 54120.00 }
      ]
    },
    {
      id: 'sales-3',
      sender: 'user',
      answer: 'Delete all test orders created in Q1 with negative revenue values.'
    },
    {
      id: 'sales-4',
      sender: 'assistant',
      answer: 'This operation is destructive and will modify the database. Please review the query below and confirm execution.',
      query: "DELETE FROM order_items WHERE revenue < 0 AND status = 'test';",
      query_type: 'DELETE',
      isPendingDestructive: true
    }
  ],
  users: [
    {
      id: 'users-1',
      sender: 'user',
      answer: 'How many new signups did we have last week, grouped by day?'
    },
    {
      id: 'users-2',
      sender: 'assistant',
      answer: 'We had a total of 1,185 new signups last week. Friday, July 14th saw the highest activity with 210 signups, reflecting a 27% increase compared to Thursday.',
      query: "SELECT DATE_TRUNC('day', created_at) as signup_day, COUNT(id) as signup_count\nFROM users\nWHERE created_at >= NOW() - INTERVAL '7 days'\nGROUP BY signup_day\nORDER BY signup_day ASC;",
      query_type: 'SELECT',
      results: [
        { Date: "Mon, Jul 10", Count: 142, Growth: "+12%" },
        { Date: "Tue, Jul 11", Count: 156, Growth: "+10%" },
        { Date: "Wed, Jul 12", Count: 189, Growth: "+21%" },
        { Date: "Thu, Jul 13", Count: 165, Growth: "-12%" },
        { Date: "Fri, Jul 14", Count: 210, Growth: "+27%" },
        { Date: "Sat, Jul 15", Count: 145, Growth: "-30%" },
        { Date: "Sun, Jul 16", Count: 178, Growth: "+22%" }
      ]
    }
  ],
  retention: [
    {
      id: 'ret-1',
      sender: 'user',
      answer: 'What is our average monthly retention rate for 2025 cohorts?'
    },
    {
      id: 'ret-2',
      sender: 'assistant',
      answer: 'The average month-1 retention rate for the 2025 cohorts is 86.25%, and the month-3 rate is 73.0%. The April cohort has shown the strongest performance.',
      query: "SELECT cohort_month, AVG(month1_rate) * 100 as month_1, AVG(month3_rate) * 100 as month_3\nFROM cohort_retention\nGROUP BY cohort_month\nORDER BY cohort_month ASC;",
      query_type: 'SELECT',
      results: [
        { Cohort: "Jan 2025", Size: "1,200 users", Month1: "85%", Month3: "72%" },
        { Cohort: "Feb 2025", Size: "1,450 users", Month1: "87%", Month3: "74%" },
        { Cohort: "Mar 2025", Size: "1,380 users", Month1: "84%", Month3: "70%" },
        { Cohort: "Apr 2025", Size: "1,600 users", Month1: "89%", Month3: "76%" }
      ]
    }
  ],
  inventory: [
    {
      id: 'inv-1',
      sender: 'user',
      answer: 'List products with stock levels under 50 and their supplier info.'
    },
    {
      id: 'inv-2',
      sender: 'assistant',
      answer: 'I found 4 products with stock levels below 50. UltraWireless Mouse is critical at 12 units. Restocking orders are recommended with LogiTech Corp immediately.',
      query: "SELECT name, stock_qty, supplier_name FROM products WHERE stock_qty < 50 LIMIT 4;",
      query_type: 'SELECT',
      results: [
        { Product: "UltraWireless Mouse", Stock: 12, Supplier: "LogiTech Corp" },
        { Product: "VividRGB Keyboard", Stock: 28, Supplier: "RazerTech Inc" },
        { Product: "HD WebCam 1080p", Stock: 35, Supplier: "CamPro Suppliers" },
        { Product: "USB-C Hub HubPro", Stock: 44, Supplier: "AnkerSupply" }
      ]
    }
  ],
  fulfillment: [
    {
      id: 'ful-1',
      sender: 'user',
      answer: 'Find order fulfillment delays exceeding 48 hours, sorted by delay.'
    },
    {
      id: 'ful-2',
      sender: 'assistant',
      answer: 'There are 3 orders with fulfillment delays exceeding 48 hours. The largest delay is FedEx order #ORD-9982 at 56 hours. Carrier transit times are normal.',
      query: "SELECT order_id, delay_hours, carrier FROM shipments WHERE delay_hours > 48 ORDER BY delay_hours DESC LIMIT 3;",
      query_type: 'SELECT',
      results: [
        { OrderID: "#ORD-9982", Delay: "56 hours", Carrier: "FedEx Express" },
        { OrderID: "#ORD-9975", Delay: "51 hours", Carrier: "DHL Global" },
        { OrderID: "#ORD-9994", Delay: "49 hours", Carrier: "UPS Ground" }
      ]
    }
  ]
};

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  
  // Resolve active dataset
  const datasetId = (params?.datasetId as string) || 'sales';
  
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [currentDataset, setCurrentDataset] = useState<Dataset | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Load all datasets the user owns (seed + localStorage)
    const allDatasets = getAllUserDatasets(MOCK_CURRENT_USER);
    setDatasets(allDatasets as Dataset[]);

    const found = allDatasets.find((d) => d.id === datasetId);
    if (!found) {
      router.push('/dashboard');
      return;
    }
    setCurrentDataset(found as Dataset);
    setIsLoading(false);
  }, [datasetId, router]);

  // States
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  // Mouse position tracking for cursor glow
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Initialize seed message feed when dataset switches
  useEffect(() => {
    if (datasetId && initialChatSeeds[datasetId]) {
      setMessages(initialChatSeeds[datasetId]);
    }
  }, [datasetId]);

  // Autoscroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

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

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const userText = inputValue;
    setInputValue('');

    // 1. Add User Message
    const userMsgId = `msg-${Date.now()}`;
    const userMsg: Message = {
      id: userMsgId,
      sender: 'user',
      answer: userText,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    // 2. Simulate AI Typing response delay
    setTimeout(() => {
      setIsTyping(false);
      
      const isDestructive = userText.toLowerCase().includes('delete') || 
                            userText.toLowerCase().includes('drop') || 
                            userText.toLowerCase().includes('update');
      
      const newAiMsgId = `msg-${Date.now() + 1}`;
      let aiMsg: Message;

      if (isDestructive) {
        // Trigger destructive query card
        aiMsg = {
          id: newAiMsgId,
          sender: 'assistant',
          answer: 'This operation is destructive and will modify the database. Please review the query below and confirm execution.',
          query: `DELETE FROM table_name WHERE status = 'expired' AND created_at < NOW() - INTERVAL '30 days';`,
          query_type: 'DELETE',
          isPendingDestructive: true
        };
      } else {
        // Standard select table response
        aiMsg = {
          id: newAiMsgId,
          sender: 'assistant',
          answer: `I executed a SELECT query on the workspace database matching your prompt "${userText}". Here is the structured output:`,
          query: `SELECT * FROM ${datasetId}_dataset LIMIT 5;`,
          query_type: 'SELECT',
          results: [
            { ID: 101, FieldA: "Sample Data Record A", MetricValue: 450.50, LastModified: "2026-07-16" },
            { ID: 102, FieldA: "Sample Data Record B", MetricValue: 789.20, LastModified: "2026-07-15" },
            { ID: 103, FieldA: "Sample Data Record C", MetricValue: 120.00, LastModified: "2026-07-14" }
          ]
        };
      }

      setMessages((prev) => [...prev, aiMsg]);
    }, 1500);
  };

  // Copy SQL Query text Helper
  const copyQuery = (sql: string, msgId: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Destructive Query execution triggers
  const handleConfirmDestructive = (msgId: string) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id === msgId) {
          return {
            ...msg,
            isPendingDestructive: false,
            answer: 'Destructive query executed successfully. Changes have been committed to the database.',
            results: [
              { "Rows Affected": 24, "Status": "Success", "Committed": "True", "TransactionID": "tx_992a014bc" }
            ]
          };
        }
        return msg;
      })
    );
  };

  const handleCancelDestructive = (msgId: string) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id === msgId) {
          return {
            ...msg,
            isPendingDestructive: false,
            isCancelled: true,
            answer: 'Transaction aborted. No query was executed on the database.'
          };
        }
        return msg;
      })
    );
  };

  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
    } else {
      setIsRecording(true);
      
      // Simulate voice capture and automatically transcribe after 3 seconds
      setTimeout(() => {
        setIsRecording((curr) => {
          if (curr) {
            setInputValue("List products with stock levels under 50 and supplier info.");
            return false;
          }
          return curr;
        });
      }, 3000);
    }
  };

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
            {/* Overlay backdrop */}
            <div 
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileSidebarOpen(false)}
            />
            {/* Sidebar content drawer */}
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

              <div className="text-left space-y-4">
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-brand-text/70 dark:text-brand-textMuted select-none block mb-1">Active Dataset</span>
                  <span className="text-xs font-extrabold text-brand-text dark:text-white bg-brand-accent/10 text-brand-accent px-2 py-1 rounded-md">{currentDataset.name}</span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-extrabold text-brand-text/70 dark:text-brand-textMuted select-none block mb-3">Columns & Types</span>
                  <div className="space-y-2 border border-brand-border/60 bg-brand-card dark:bg-brand-bg rounded-xl p-3 max-h-[450px] overflow-y-auto shadow-sm">
                    {datasetSchemas[datasetId]?.map((col, index) => (
                      <div key={index} className="flex items-center justify-between text-xs py-1.5 border-b border-brand-border dark:border-brand-borderMuted/30 last:border-b-0">
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">{col.column}</span>
                        <span className="text-[10px] font-bold text-slate-600 dark:text-brand-textMuted bg-slate-100 dark:bg-transparent px-1.5 py-0.5 rounded">{col.type}</span>
                      </div>
                    )) || (
                      <span className="text-xs text-brand-textMuted italic">Schema information not loaded.</span>
                    )}
                  </div>
                </div>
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
              onClick={() => setSchemaOpen(true)}
              variant="secondary" 
              size="sm"
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5"
            >
              <LayoutGrid className="h-4 w-4 text-brand-accent" />
              <span className="hidden sm:inline">View Schema</span>
            </Button>
          </header>

<<<<<<< Updated upstream
          {/* Chat Messages Log list */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 pb-24">
=======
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

>>>>>>> Stashed changes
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
                    
                    {/* Assistant Message card */}
                    <Card className="border-brand-border bg-brand-card/90 dark:bg-brand-card/95 backdrop-blur-md rounded-2xl overflow-hidden shadow-md">
                      
                      {/* Message answer body */}
                      <CardContent className="p-4 sm:p-5 text-left">
                        <p className="text-xs sm:text-sm leading-relaxed text-brand-text">
                          {msg.answer}
                        </p>
                      </CardContent>
                      
                      {/* Renders Destructive warning triggers */}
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
                                onClick={() => handleConfirmDestructive(msg.id)}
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

                      {/* Code tabs section (if SQL Query or Results are present) */}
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

            {/* Simulated typing indicator */}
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

<<<<<<< Updated upstream
          {/* Bottom Fixed Message input panel */}
          <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-brand-border bg-brand-card/80 backdrop-blur-md select-none shrink-0">
            <form onSubmit={handleSend} className="max-w-4xl mx-auto flex items-center gap-2">
=======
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
>>>>>>> Stashed changes
              <Input
                placeholder={isRecording ? "Listening to audio query..." : "Ask a question about your data..."}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="rounded-full flex-1 px-5 min-h-[44px] bg-brand-input focus:scale-100 placeholder-brand-textMuted/45 text-sm"
                disabled={isTyping || isRecording}
              />
              
              {/* Record Audio Button */}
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
      {/* Tab Triggers */}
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
            SQL Query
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

      {/* Tab Contents */}
      <div className="p-4 sm:p-5 text-left text-xs sm:text-sm">
        {activeTab === 'answer' && (
          <div className="text-brand-textMuted leading-relaxed font-medium">
            <div className="flex items-start gap-2 bg-brand-accent/[0.03] border border-brand-accent/10 rounded-xl p-3 mb-2">
              <Info className="h-4.5 w-4.5 text-brand-accent shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                This response represents natural language vector-indexed metadata mapping. The data results show the returned dataset mock values.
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

// Sub-component rendering data table with sorting and pagination
function ResultsTable({ data }: { data: Array<Record<string, any>> }) {
  if (data.length === 0) {
    return (
      <div className="text-center py-6 text-xs text-brand-textMuted italic select-none">
        No records returned.
      </div>
    );
  }

  const columns = Object.keys(data[0]);

  // States for sorting
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Sorting handler
  const handleSort = (column: string) => {
    if (sortKey === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(column);
      setSortOrder('asc');
    }
  };

  // Sort rows based on sort key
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

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 3;
  const totalPages = Math.ceil(sortedData.length / rowsPerPage);

  const paginatedData = sortedData.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  // Formatting helper for currency/numbers
  const formatCell = (val: any) => {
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
      {/* Table container with horizontal scroll */}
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
                      <div className="h-3 w-3 opacity-0 group-hover:opacity-100" />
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

      {/* Pagination Controls */}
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
