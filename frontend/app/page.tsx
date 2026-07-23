'use strict';

'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { 
  Database, 
  Sparkles, 
  ShieldCheck, 
  ArrowRight, 
  Send, 
  Terminal, 
  Table2, 
  MessageSquare, 
  CheckCircle, 
  Flame, 
  Cpu, 
  ChevronRight,
  FileSpreadsheet
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';

interface DemoItem {
  id: string;
  tabLabel: string;
  question: string;
  sql: string;
  table: Array<Record<string, any>>;
  answer: string;
}

const demoQuestions: DemoItem[] = [
  {
    id: 'sales',
    tabLabel: 'Sales & Revenue',
    question: "Show me the top 3 product categories by revenue in Q2.",
    sql: "SELECT category, SUM(revenue) as total_rev\nFROM order_items\nJOIN products ON products.id = order_items.product_id\nWHERE order_items.created_at BETWEEN '2026-04-01' AND '2026-06-30'\nGROUP BY category\nORDER BY total_rev DESC\nLIMIT 3;",
    table: [
      { Category: "Electronics", Orders: 1420, Revenue: "$124,500.00" },
      { Category: "Apparel & Shoes", Orders: 2890, Revenue: "$89,200.00" },
      { Category: "Home & Kitchen", Orders: 980, Revenue: "$54,120.00" }
    ],
    answer: "Here are the top 3 product categories by revenue in Q2. Electronics led with $124.5k in sales across 1,420 orders, followed closely by Apparel."
  },
  {
    id: 'users',
    tabLabel: 'User Signups',
    question: "How many new signups did we have last week, grouped by day?",
    sql: "SELECT DATE_TRUNC('day', created_at) as signup_day, COUNT(id) as signup_count\nFROM users\nWHERE created_at >= NOW() - INTERVAL '7 days'\nGROUP BY signup_day\nORDER BY signup_day ASC;",
    table: [
      { Date: "Mon, Jul 10", Count: 142, Growth: "+12%" },
      { Date: "Tue, Jul 11", Count: 156, Growth: "+10%" },
      { Date: "Wed, Jul 12", Count: 189, Growth: "+21%" },
      { Date: "Thu, Jul 13", Count: 165, Growth: "-12%" },
      { Date: "Fri, Jul 14", Count: 210, Growth: "+27%" },
      { Date: "Sat, Jul 15", Count: 145, Growth: "-30%" },
      { Date: "Sun, Jul 16", Count: 178, Growth: "+22%" }
    ],
    answer: "We had a total of 1,185 new signups last week. Friday saw the highest activity with 210 signups, reflecting a 27% increase compared to Thursday."
  },
  {
    id: 'retention',
    tabLabel: 'Cohort Retention',
    question: "What is our average monthly retention rate for 2025 cohorts?",
    sql: "SELECT cohort_month, AVG(retention_rate) * 100 as avg_retention\nFROM cohort_retention\nWHERE cohort_month BETWEEN '2025-01-01' AND '2025-12-31'\nGROUP BY cohort_month\nORDER BY cohort_month ASC;",
    table: [
      { Cohort: "Jan 2025", Size: "1,200 users", Month1: "85%", Month3: "72%" },
      { Cohort: "Feb 2025", Size: "1,450 users", Month1: "87%", Month3: "74%" },
      { Cohort: "Mar 2025", Size: "1,380 users", Month1: "84%", Month3: "70%" },
      { Cohort: "Apr 2025", Size: "1,600 users", Month1: "89%", Month3: "76%" }
    ],
    answer: "The average month-1 retention rate for the 2025 cohorts is 86.25%, and the month-3 rate is 73.0%. The April cohort has shown the strongest performance."
  },
  {
    id: 'inventory',
    tabLabel: 'Stock Levels',
    question: "List products with stock levels under 50 and their supplier info.",
    sql: "SELECT p.name, p.stock_qty, s.supplier_name, s.contact_email\nFROM products p\nJOIN suppliers s ON p.supplier_id = s.id\nWHERE p.stock_qty < 50\nORDER BY p.stock_qty ASC\nLIMIT 4;",
    table: [
      { Product: "UltraWireless Mouse", Stock: 12, Supplier: "LogiTech Corp", Status: "Critical" },
      { Product: "VividRGB Keyboard", Stock: 28, Supplier: "RazerTech Inc", Status: "Low Stock" },
      { Product: "HD WebCam 1080p", Stock: 35, Supplier: "CamPro Suppliers", Status: "Low Stock" },
      { Product: "USB-C Hub HubPro", Stock: 44, Supplier: "AnkerSupply", Status: "Warning" }
    ],
    answer: "I found 4 products with stock levels below 50. UltraWireless Mouse is critical at 12 units. Restocking orders are recommended with LogiTech Corp immediately."
  },
  {
    id: 'fulfillment',
    tabLabel: 'Order Delays',
    question: "Find order fulfillment delays exceeding 48 hours, sorted by delay.",
    sql: "SELECT order_id, customer_id, shipping_status, AGE(shipped_at, created_at) as delay_hours\nFROM orders\nWHERE shipped_at - created_at > INTERVAL '48 hours'\nORDER BY delay_hours DESC\nLIMIT 3;",
    table: [
      { OrderID: "#ORD-9982", Delay: "56 hours", Carrier: "FedEx Express", Destination: "NY, USA" },
      { OrderID: "#ORD-9975", Delay: "51 hours", Carrier: "DHL Global", Destination: "CA, USA" },
      { OrderID: "#ORD-9994", Delay: "49 hours", Carrier: "UPS Ground", Destination: "TX, USA" }
    ],
    answer: "There are 3 orders with fulfillment delays exceeding 48 hours. The largest delay is FedEx order #ORD-9982 at 56 hours. Carrier transit times are normal."
  }
];

export default function LandingPage() {
  // Interactive mock state
  const [activeTab, setActiveTab] = useState<string>('sales');
  const [messages, setMessages] = useState<Array<{ sender: 'user' | 'assistant', text: string, sql?: string, table?: Array<Record<string, any>> }>>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Mouse position tracking with elastic interpolation (lerp) for buttery-smooth glide
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

  // Autoplay rotation state
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const autoPlayIndexRef = useRef(0);

  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const animationFrameIdRef = useRef<number | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mediaQuery.matches);
    const mediaListener = (e: MediaQueryListEvent) => setIsTouchDevice(e.matches);
    mediaQuery.addEventListener('change', mediaListener);

    if (mediaQuery.matches) {
      return () => mediaQuery.removeEventListener('change', mediaListener);
    }

    const handleGlobalMouseMove = (e: MouseEvent) => {
      targetPosRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', handleGlobalMouseMove);

    // Frame update loop with dampening
    const updateCoordinates = () => {
      const target = targetPosRef.current;
      const current = currentPosRef.current;
      
      const dx = target.x - current.x;
      const dy = target.y - current.y;
      
      // Lerp interpolation factor: 0.08 for smooth, delayed glide
      current.x += dx * 0.08;
      current.y += dy * 0.08;
      
      setMousePos({ x: current.x, y: current.y });
      animationFrameIdRef.current = requestAnimationFrame(updateCoordinates);
    };
    
    animationFrameIdRef.current = requestAnimationFrame(updateCoordinates);

    return () => {
      mediaQuery.removeEventListener('change', mediaListener);
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
    };
  }, []);

  // Run the demo action
  const triggerDemo = (id: string) => {
    const qIndex = demoQuestions.findIndex(q => q.id === id);
    if (qIndex !== -1) {
      autoPlayIndexRef.current = qIndex;
    }
    setActiveTab(id);
    setIsTyping(true);
    setMessages([]);

    const selectedDemo = demoQuestions.find(q => q.id === id);
    if (!selectedDemo) return;

    // Simulate typing delay
    setTimeout(() => {
      setMessages(prev => [...prev, { sender: 'user', text: selectedDemo.question }]);
      
      setTimeout(() => {
        setIsTyping(false);
        setMessages(prev => [...prev, { 
          sender: 'assistant', 
          text: selectedDemo.answer,
          sql: selectedDemo.sql,
          table: selectedDemo.table
        }]);
      }, 1200);
    }, 300);
  };

  // Trigger default demo on load
  useEffect(() => {
    triggerDemo('sales');
  }, []);

  // Autoplay Rotation loop (fires every 5 seconds if not paused by user interaction)
  useEffect(() => {
    if (!isAutoPlaying) return;

    const interval = setInterval(() => {
      const nextIndex = (autoPlayIndexRef.current + 1) % demoQuestions.length;
      autoPlayIndexRef.current = nextIndex;
      const nextQuestion = demoQuestions[nextIndex];
      
      setActiveTab(nextQuestion.id);
      setIsTyping(true);
      setMessages([]);

      setTimeout(() => {
        setMessages([{ sender: 'user', text: nextQuestion.question }]);
        
        setTimeout(() => {
          setIsTyping(false);
          setMessages(prev => [...prev, {
            sender: 'assistant',
            text: nextQuestion.answer,
            sql: nextQuestion.sql,
            table: nextQuestion.table
          }]);
        }, 1200);
      }, 300);

    }, 5000);

    return () => clearInterval(interval);
  }, [isAutoPlaying]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    setIsAutoPlaying(false); // Stop autoplay when custom input is submitted
    const userText = inputValue;
    setInputValue('');
    setMessages(prev => [...prev, { sender: 'user', text: userText }]);
    setIsTyping(true);

    setTimeout(() => {
      setIsTyping(false);
      setMessages(prev => [...prev, {
        sender: 'assistant',
        text: "I've processed your query. Since the live database connection is not active in this sandbox, here is a mock response demonstrating natural language execution.",
        sql: `SELECT * FROM custom_dataset WHERE query LIKE '%${userText.toLowerCase().replace(/[^a-z0-9]/g, '_')}%' LIMIT 5;`,
        table: [
          { ID: 101, Name: "Example Row A", Value: "$4,250.00", Status: "Verified" },
          { ID: 102, Name: "Example Row B", Value: "$8,900.00", Status: "Pending" }
        ]
      }]);
    }, 1000);
  };

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen relative overflow-hidden">
      {!isTouchDevice && (
        <div
          id="cursor-glow"
          className="cursor-glow fixed top-0 left-0 w-[450px] h-[450px] rounded-full pointer-events-none z-0 transition-transform duration-150 ease-out"
          style={{
            transform: `translate3d(${mousePos.x - 225}px, ${mousePos.y - 225}px, 0)`,
          }}
        />
      )}

      {/* Dynamic Cursor-Tracking Checkerboard Grid Pattern (Chess Box Structure) */}
      <div 
        className="fixed inset-0 pointer-events-none z-0 select-none opacity-50"
        style={{
          backgroundImage: `
            linear-gradient(to right, var(--brand-grid-line) 1px, transparent 1px),
            linear-gradient(to bottom, var(--brand-grid-line) 1px, transparent 1px)
          `,
          backgroundSize: '32px 32px',
          maskImage: isTouchDevice 
            ? 'radial-gradient(circle 350px at 50% 30%, black, transparent 80%)'
            : `radial-gradient(circle 250px at ${mousePos.x}px ${mousePos.y}px, black, transparent)`,
          WebkitMaskImage: isTouchDevice 
            ? 'radial-gradient(circle 350px at 50% 30%, black, transparent 80%)'
            : `radial-gradient(circle 250px at ${mousePos.x}px ${mousePos.y}px, black, transparent)`,
        }}
      />
      {/* Top Navbar Component */}
      <Navbar pageType="landing" />

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-16 md:pt-24 md:pb-24">
        {/* Glow Effects */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] sm:w-[550px] h-[350px] sm:h-[550px] bg-brand-accent/10 rounded-full blur-[100px] sm:blur-[130px] pointer-events-none" />
        
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <Badge variant="default" className="mb-6 py-1 px-3 border-brand-accent/35 text-brand-accent dark:text-indigo-200">
            <Flame className="w-3.5 h-3.5 text-orange-500 mr-1.5 fill-orange-500" />
            Empowering Teams with AI Data Analytics
          </Badge>
          
          <h1 className="text-3xl sm:text-6xl font-extrabold tracking-tight text-brand-text mb-6 leading-[1.15] max-w-4xl mx-auto">
            Chat with your database.{' '}
            <span className="bg-gradient-to-r from-brand-accent via-indigo-500 to-brand-accentViolet bg-clip-text text-transparent">
              NO Query Required.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-brand-textMuted max-w-2xl mx-auto mb-10 font-normal leading-relaxed">
            Upload databases, warehouse tables, or spreadsheets. Ask complex business queries in plain English and get visualized results instantly.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
            <Link href="/upload" className="w-full sm:w-auto">
              <Button size="lg" variant="primary" className="w-full sm:w-auto flex items-center justify-center gap-2 group min-h-[44px]">
                Upload Database
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Button>
            </Link>
            <a href="#demo" className="w-full sm:w-auto">
              <Button size="lg" variant="secondary" className="w-full sm:w-auto justify-center min-h-[44px]">
                Watch Demo
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* Simulated Interactive Mockup Area (Maintained as Dark showcase for premium vibe) */}
      <section id="demo" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 relative">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-brand-accent/5 to-transparent blur-[80px] pointer-events-none" />
        
        {/* Mockup Frame wrapper */}
        <div className="relative rounded-xl border border-brand-border bg-brand-card shadow-xl md:shadow-[0_20px_50px_rgba(0,0,0,0.3)] dark:md:shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden transition-all duration-200">
          {/* Mockup title bar */}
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
            <div className="w-12" /> {/* Spacer */}
          </div>

          {/* Workspace Body (stacks on mobile, side-by-side on desktop) */}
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
                      onClick={() => {
                        setIsAutoPlaying(false);
                        triggerDemo(q.id);
                      }}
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
                        onClick={() => {
                          setIsAutoPlaying(false);
                          triggerDemo(q.id);
                        }}
                        className={`w-full text-left p-2 bg-brand-input hover:bg-brand-border/40 border rounded-lg text-[10px] text-brand-text transition-all cursor-pointer leading-tight min-h-[40px] flex flex-col justify-center ${
                          activeTab === q.id ? 'border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent/20' : 'border-brand-border'
                        }`}
                      >
                        <span className={`w-full block line-clamp-2 ${activeTab === q.id ? 'text-brand-accent font-bold' : 'text-brand-textMuted'}`}>
                          "{q.question}"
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

            {/* Chat Interface Container */}
            <div className="lg:col-span-3 flex flex-col bg-brand-card h-full">
              {/* Chat Stream Header */}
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

              {/* Chat Messages */}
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
                    {/* User Message */}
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

                    {/* Assistant Message */}
                    {msg.sender === 'assistant' && (
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-brand-accent to-brand-accentViolet flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0 select-none">
                          AI
                        </div>
                        <div className="flex-1 space-y-4 max-w-[90%]">
                          {/* Answer Text */}
                          <div className="text-xs sm:text-sm leading-relaxed text-brand-text">
                            {msg.text}
                          </div>

                          {/* Dynamic SQL query bubble */}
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

                          {/* Dynamic Data Table output */}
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

              {/* Chat Input Field */}
              <form onSubmit={handleCustomSubmit} className="p-3 sm:p-4 border-t border-brand-border bg-brand-border-muted/30 flex gap-2">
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

      {/* Feature Section */}
      <section id="features" className="relative z-10 bg-brand-card py-20 border-t border-b border-brand-border transition-all duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand-text mb-4">
              Supercharge your analytics workflow
            </h2>
            <p className="text-sm sm:text-base text-brand-textMuted leading-relaxed">
              Everything you need to fetch, view, and analyze database tables using simple English conversation. Designed for product, growth, and ops teams.
            </p>
          </div>

          {/* 3-Column Features - Stacks on mobile */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <Card hoverEffect className="p-8 flex flex-col gap-4">
              <div className="h-10 w-10 rounded-lg bg-brand-accent/10 border border-brand-accent/35 flex items-center justify-center shrink-0">
                <Database className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
              </div>
              <h3 className="text-lg font-bold text-brand-text">Connect any database</h3>
              <p className="text-sm text-brand-textMuted leading-relaxed">
                Connect SQL warehouses (PostgreSQL, MySQL), NoSQL databases, or drag-and-drop CSV and Excel files. Establish secure read-only syncs in under 30 seconds.
              </p>
              <div className="mt-auto pt-4 flex items-center text-xs font-semibold text-brand-accent hover:text-brand-accent/80 transition-colors cursor-pointer gap-1 group select-none">
                Learn about connectors
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Card>

            {/* Feature 2 */}
            <Card hoverEffect className="p-8 flex flex-col gap-4">
              <div className="h-10 w-10 rounded-lg bg-brand-accent/10 border border-brand-accent/35 flex items-center justify-center shrink-0">
                <Cpu className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
              </div>
              <h3 className="text-lg font-bold text-brand-text">Ask in plain English</h3>
              <p className="text-sm text-brand-textMuted leading-relaxed">
                No complex JOIN or GROUP BY syntax required. Our query-generation engine translates English questions into high-performance SQL optimized for your schema.
              </p>
              <div className="mt-auto pt-4 flex items-center text-xs font-semibold text-brand-accent hover:text-brand-accent/80 transition-colors cursor-pointer gap-1 group select-none">
                Try writing queries
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Card>

            {/* Feature 3 */}
            <Card hoverEffect className="p-8 flex flex-col gap-4">
              <div className="h-10 w-10 rounded-lg bg-brand-accent/10 border border-brand-accent/35 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
              </div>
              <h3 className="text-lg font-bold text-brand-text">Get instant, safe results</h3>
              <p className="text-sm text-brand-textMuted leading-relaxed">
                Render outputs immediately as formatted data tables, Excel downloads, or charts. Data is kept private. We support read-only queries with robust safety guardrails.
              </p>
              <div className="mt-auto pt-4 flex items-center text-xs font-semibold text-brand-accent hover:text-brand-accent/80 transition-colors cursor-pointer gap-1 group select-none">
                Read security whitepaper
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Security Banner */}
      <section id="security" className="py-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-6 text-emerald-600 dark:text-emerald-400 shrink-0">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h3 className="text-xl sm:text-2xl font-bold text-brand-text mb-3">Enterprise Grade Data Isolation</h3>
        <p className="text-brand-textMuted max-w-xl mx-auto mb-8 text-xs sm:text-sm leading-relaxed">
          Your source credentials are encrypted at rest. PromptQL operates in read-only mode, meaning it cannot modify, overwrite, or delete any of your database records.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 text-xs text-brand-textMuted font-medium">
          <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" /> Read-Only Access Only</span>
          <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" /> AES-256 Encryption</span>
          <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" /> SOC2 Compliant</span>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-brand-border bg-brand-card/50 py-12 transition-all duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 select-none">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-gradient-to-br from-brand-accent to-brand-accentViolet">
              <Database className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold text-brand-text tracking-tight">PromptQL</span>
          </div>
          
          <p className="text-xs text-brand-textMuted">
            &copy; 2026 PromptQL Inc. All rights reserved.
          </p>

          <div className="flex items-center gap-6 text-xs text-brand-textMuted">
            <a href="#" className="hover:text-brand-text transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-brand-text transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-brand-text transition-colors">Security Details</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
