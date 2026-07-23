'use strict';
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  MessageSquare, Send, Sparkles, Database, CheckCircle2, ArrowRight, Loader2
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/Button';

// ─── Scripted conversation ─────────────────────────────────────────────────
interface Turn {
  from: 'ai' | 'user';
  text: string;
}

// These are the AI-side lines in order. After each AI turn, the user types.
const AI_SCRIPT = [
  "Hi! I'm PromptQL 👋 I'll help you set up your database in just a few questions.\n\nFirst — what would you like to name your database? For example: **Customer Database** or **Product Catalog**.",
  "Got it! And roughly how many rows of data do you expect to start with — just a ballpark is fine. For example: under 1,000, 10k–50k, or hundreds of thousands?",
  "Perfect. Last one: which fields matter most to you? For example for customers you might say *name, email, signup date, plan*. Just list them in plain English — I'll figure out the right data types.",
  "🎉 That's everything I need!\n\nI've created a **{datasetName}** dataset with the schema you described, ready for querying. Redirecting you to your new workspace now…",
];

// Use the user's first answer directly as the database name
function deriveDatasetName(firstAnswer: string): string {
  const trimmed = firstAnswer.trim();
  if (!trimmed) return 'My Database';
  // Capitalize first letter of each word just to make it look like a nice title
  return trimmed.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export default function CreateDatasetChatPage() {
  const router = useRouter();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [aiStep, setAiStep] = useState(0);          // which AI line comes next
  const [isTyping, setIsTyping] = useState(false);   // AI "thinking" indicator
  const [isFinished, setIsFinished] = useState(false);
  const [datasetName, setDatasetName] = useState('Your Dataset');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ─── Kick off with the first AI message ──────────────────────────────────
  useEffect(() => {
    setIsTyping(true);
    const t = setTimeout(() => {
      setTurns([{ from: 'ai', text: AI_SCRIPT[0] }]);
      setAiStep(1);
      setIsTyping(false);
    }, 800);
    return () => clearTimeout(t);
  }, []);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, isTyping]);

  // Focus input when not typing
  useEffect(() => {
    if (!isTyping && !isFinished) inputRef.current?.focus();
  }, [isTyping, isFinished]);

  // ─── Handle user send ─────────────────────────────────────────────────────
  const handleSend = () => {
    const text = inputValue.trim();
    if (!text || isTyping || isFinished) return;

    // Record first answer for dataset name
    const newName = aiStep === 1 ? deriveDatasetName(text) : datasetName;
    if (aiStep === 1) setDatasetName(newName);

    setInputValue('');
    setTurns((prev) => [...prev, { from: 'user', text }]);

    const nextAiIndex = aiStep;
    setIsTyping(true);

    setTimeout(() => {
      const rawLine = AI_SCRIPT[nextAiIndex] ?? '';
      const line = rawLine.replace('{datasetName}', newName);
      setTurns((prev) => [...prev, { from: 'ai', text: line }]);
      setAiStep((s) => s + 1);
      setIsTyping(false);

      // Last AI turn → mark finished, save to localStorage, redirect
      if (nextAiIndex === AI_SCRIPT.length - 1) {
        setIsFinished(true);
        const newDataset = {
          id: newName.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now(),
          name: newName,
          type: 'AI-Generated',
          format: 'csv',
          status: 'ready',
          createdAt: new Date().toISOString(),
        };
        try {
          const raw = localStorage.getItem('promptql_datasets');
          const list = raw ? JSON.parse(raw) : [];
          list.push(newDataset);
          localStorage.setItem('promptql_datasets', JSON.stringify(list));
        } catch { /* ignore */ }

        setTimeout(() => router.push('/dashboard'), 2200);
      }
    }, 1100 + Math.random() * 400);
  };

  // ─── Render a single message bubble ──────────────────────────────────────
  const renderText = (text: string) =>
    text.split('\n').map((line, i) => {
      // basic markdown bold: **text**
      const parts = line.split(/\*\*(.+?)\*\*/g);
      return (
        <span key={i}>
          {parts.map((p, j) =>
            j % 2 === 1 ? <strong key={j}>{p}</strong> : p
          )}
          {i < text.split('\n').length - 1 && <br />}
        </span>
      );
    });

  const userAnswerCount = turns.filter((t) => t.from === 'user').length;
  const progressPct = Math.min(100, Math.round((userAnswerCount / 3) * 100));

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen">
      <Navbar pageType="upload" />

      <div className="flex-1 flex flex-col max-w-2xl mx-auto w-full px-4 py-6 gap-4">
        {/* Header */}
        <div className="flex items-center gap-3 pb-2 border-b border-brand-border/60">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-accent to-brand-accentViolet shadow-[0_0_15px_rgba(99,102,241,0.2)]">
            <MessageSquare className="h-4.5 w-4.5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-brand-text">Build by Chatting</h1>
            <p className="text-[11px] text-brand-textMuted font-medium">Answer 3 quick questions — we'll handle the schema</p>
          </div>

          {/* Progress bar */}
          <div className="ml-auto flex flex-col items-end gap-1">
            <span className="text-[10px] text-brand-textMuted font-semibold">{userAnswerCount}/3 answered</span>
            <div className="w-24 h-1.5 rounded-full bg-brand-border overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-accent to-brand-accentViolet transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Message feed */}
        <div className="flex-1 overflow-y-auto flex flex-col gap-4 pb-2 min-h-0" style={{ maxHeight: 'calc(100vh - 280px)' }}>
          {turns.map((turn, i) => (
            <div
              key={i}
              className={`flex gap-3 ${turn.from === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {/* Avatar */}
              {turn.from === 'ai' ? (
                <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-brand-accent to-brand-accentViolet flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(99,102,241,0.2)]">
                  <Database className="h-4 w-4 text-white" />
                </div>
              ) : (
                <div className="h-8 w-8 rounded-xl bg-brand-input border border-brand-border flex items-center justify-center shrink-0 text-xs font-bold text-brand-accent">
                  {/* User initial */}U
                </div>
              )}

              {/* Bubble */}
              <div
                className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm font-medium leading-relaxed ${
                  turn.from === 'ai'
                    ? 'bg-brand-card border border-brand-border text-brand-text rounded-tl-sm'
                    : 'bg-brand-accent text-white rounded-tr-sm'
                }`}
              >
                {renderText(turn.text)}
              </div>
            </div>
          ))}

          {/* AI typing indicator */}
          {isTyping && (
            <div className="flex gap-3">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-brand-accent to-brand-accentViolet flex items-center justify-center shrink-0">
                <Loader2 className="h-4 w-4 text-white animate-spin" />
              </div>
              <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-brand-card border border-brand-border flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand-textMuted/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="h-2 w-2 rounded-full bg-brand-textMuted/40 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="h-2 w-2 rounded-full bg-brand-textMuted/40 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          )}

          {/* Success state */}
          {isFinished && !isTyping && (
            <div className="flex items-center justify-center gap-2 py-3 text-emerald-500 text-sm font-bold animate-slideFade">
              <CheckCircle2 className="h-5 w-5" />
              Dataset created! Redirecting to dashboard…
              <ArrowRight className="h-4 w-4 animate-bounce" />
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        {!isFinished && (
          <form
            onSubmit={(e) => { e.preventDefault(); handleSend(); }}
            className="flex items-center gap-3 p-3 rounded-2xl border border-brand-border bg-brand-card shadow-sm"
          >
            <input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isTyping || isFinished || aiStep === 0}
              placeholder={isTyping ? 'PromptQL is thinking…' : 'Type your answer…'}
              className="flex-1 bg-transparent text-sm font-medium text-brand-text placeholder:text-brand-textMuted/50 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isTyping || isFinished}
              className="p-2.5 rounded-xl bg-brand-accent text-white hover:bg-brand-accent/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-brand-accent/40 shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Hint */}
        {!isFinished && (
          <p className="text-center text-[10px] text-brand-textMuted/50 font-semibold select-none flex items-center justify-center gap-1">
            <Sparkles className="h-3 w-3 text-brand-accent/40" />
            Press Enter or click Send to reply
          </p>
        )}
      </div>
    </div>
  );
}
