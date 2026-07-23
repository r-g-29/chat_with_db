'use strict';

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Database, Sparkles, Plus, ArrowRight, Server, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Navbar } from '@/components/Navbar';
import { DashboardSidebar } from '@/components/DashboardSidebar';
import { ProtectedRoute } from '@/components/ProtectedRoute';

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  );
}

function DashboardContent() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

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

    // Frame loop with lerp delay
    const updateCoordinates = () => {
      const target = targetPosRef.current;
      const current = currentPosRef.current;
      
      const dx = target.x - current.x;
      const dy = target.y - current.y;
      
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

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-brand-bg text-brand-text relative overflow-hidden">
      {/* Top Header Navbar */}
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

      {/* Main Layout Container */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden h-[calc(100vh-64px)]">
        
        {/* Left Side: Sidebar */}
        <div className="w-full lg:w-auto shrink-0 h-full border-b lg:border-b-0 border-brand-border block">
          <DashboardSidebar />
        </div>

        {/* Right Side: Empty State Main Area */}
        <main className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center overflow-y-auto relative z-10 bg-brand-bg">
          {/* Decorative background glows */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[350px] bg-brand-accent/5 rounded-full blur-[90px] pointer-events-none" />

          {/* SVG Empty State Graphic */}
          <div className="relative mb-8 w-48 h-48 flex items-center justify-center select-none animate-hoverFloat">
            <svg className="w-full h-full filter drop-shadow-[0_8px_20px_rgba(99,102,241,0.12)]" viewBox="0 0 200 200" fill="none">
              {/* Outer orbit ring */}
              <circle cx="100" cy="100" r="70" stroke="var(--brand-border)" strokeWidth="1" strokeDasharray="4 4" />
              
              {/* Floating tech node circles */}
              <circle cx="50" cy="60" r="5" fill="#8B5CF6" className="animate-pulse" />
              <circle cx="150" cy="140" r="4" fill="#6366F1" className="animate-pulse" style={{ animationDelay: '1s' }} />
              
              {/* Center Database Stack */}
              {/* Cylinder 3 (Top) */}
              <path d="M70 70 C70 62 130 62 130 70 C130 78 70 78 70 70 Z" className="fill-slate-200 dark:fill-[#1C1F2E]" stroke="var(--brand-border)" strokeWidth="2" />
              <path d="M70 70 L70 85 C70 93 130 93 130 85 L130 70" className="fill-slate-200 dark:fill-[#1C1F2E]" stroke="var(--brand-border)" strokeWidth="2" />
              
              {/* Cylinder 2 (Middle) */}
              <path d="M70 95 C70 87 130 87 130 95 C130 103 70 103 70 95 Z" className="fill-slate-300 dark:fill-[#161922]" stroke="var(--brand-border)" strokeWidth="2" />
              <path d="M70 95 L70 110 C70 118 130 118 130 110 L130 95" className="fill-slate-300 dark:fill-[#161922]" stroke="var(--brand-border)" strokeWidth="2" />
              
              {/* Cylinder 1 (Bottom) */}
              <path d="M70 120 C70 112 130 112 130 120 C130 128 70 128 70 120 Z" className="fill-slate-400 dark:fill-[#11131A]" stroke="var(--brand-border)" strokeWidth="2" />
              <path d="M70 120 L70 135 C70 143 130 143 130 135 L130 120" className="fill-slate-400 dark:fill-[#11131A]" stroke="var(--brand-border)" strokeWidth="2" />
              
              {/* Glowing database details */}
              <circle cx="100" cy="70" r="3" fill="#6366F1" />
              <circle cx="100" cy="95" r="3" fill="#8B5CF6" />
              <circle cx="100" cy="120" r="3" fill="#6366F1" />
              
              {/* Search sparkle */}
              <path d="M125 60 L135 60 M130 55 L130 65" stroke="#D946EF" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <Sparkles className="absolute right-8 top-8 h-7 w-7 text-indigo-400 dark:text-indigo-300 animate-pulse" />
            <Database className="absolute left-6 bottom-8 h-6 w-6 text-purple-400 dark:text-purple-300 animate-bounce" style={{ animationDuration: '4s' }} />
          </div>

          {/* Texts & Prompts */}
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight mb-2">
            No Dataset Selected
          </h2>
          <p className="text-sm text-brand-textMuted max-w-md mb-8 leading-relaxed font-semibold">
            Choose a database workspace from the sidebar list to start a chat session and query your tables in plain English.
          </p>

          {/* Quick Actions Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl w-full">
            <Link href="/upload" className="block group">
              <div className="p-5 rounded-2xl border border-brand-border bg-brand-card hover:bg-brand-input hover:border-brand-accent/40 text-left transition-all h-full flex flex-col justify-between group-hover:scale-[1.01]">
                <div>
                  <div className="h-9 w-9 rounded-xl bg-brand-accent/15 flex items-center justify-center text-brand-accent mb-4">
                    <Plus className="h-5 w-5" />
                  </div>
                  <h4 className="text-sm font-bold mb-1 group-hover:text-brand-accent transition-colors">Upload New Dataset</h4>
                  <p className="text-xs text-brand-textMuted leading-relaxed font-semibold">Upload SQL dumps, JSON/BSON, Parquet or CSV logs.</p>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-bold text-brand-accent mt-4">
                  Go to upload panel <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </Link>

            <Link href="/create-dataset" className="block group">
              <div className="p-5 rounded-2xl border border-brand-border bg-brand-card hover:bg-brand-input hover:border-brand-accent/40 text-left transition-all h-full flex flex-col justify-between group-hover:scale-[1.01]">
                <div>
                  <div className="h-9 w-9 rounded-xl bg-brand-accentViolet/15 flex items-center justify-center text-brand-accentViolet mb-4">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <h4 className="text-sm font-bold mb-1 group-hover:text-brand-accentViolet transition-colors">Create Dataset</h4>
                  <p className="text-xs text-brand-textMuted leading-relaxed font-semibold">Use our AI or connect your existing schema to start chatting with your data.</p>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-bold text-brand-accentViolet mt-4">
                  Go to create dataset panel <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          </div>
        </main>

      </div>
    </div>
  );
}
