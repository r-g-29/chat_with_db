'use strict';
'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Terminal, MessageSquare, FileSpreadsheet, ArrowRight, Sparkles, Database
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';

interface Option {
  id: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  badge: string;
  badgeColor: string;
  href: string;
}

export default function CreateDatasetPage() {
  const [selected, setSelected] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches);
    const listener = (e: MediaQueryListEvent) => setIsTouchDevice(e.matches);
    mq.addEventListener('change', listener);
    if (mq.matches) return () => mq.removeEventListener('change', listener);

    const onMove = (e: MouseEvent) => { targetPosRef.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('mousemove', onMove);

    const tick = () => {
      const t = targetPosRef.current, c = currentPosRef.current;
      c.x += (t.x - c.x) * 0.08;
      c.y += (t.y - c.y) * 0.08;
      setMousePos({ x: c.x, y: c.y });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      mq.removeEventListener('change', listener);
      window.removeEventListener('mousemove', onMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const options: Option[] = [
    {
      id: 'query',
      icon: <Terminal className="h-7 w-7" />,
      title: 'Build with a Query',
      description: 'Already have a SQL schema or dump? Paste it directly and PromptQL will index it instantly.',
      badge: 'For Developers',
      badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
      href: '/create-dataset/query',
    },
    {
      id: 'chat',
      icon: <MessageSquare className="h-7 w-7" />,
      title: 'Build by Chatting',
      description: 'Tell us in plain English what data you want to track. Our AI will ask a few questions and create your dataset for you.',
      badge: 'Recommended',
      badgeColor: 'bg-brand-accent/10 text-brand-accent border-brand-accent/20',
      href: '/create-dataset/chat',
    },
  ];

  const handleSelect = (opt: Option) => {
    setSelected(opt.id);
    setTimeout(() => router.push(opt.href), 220);
  };

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen relative overflow-hidden">
      {/* Cursor glow */}
      {!isTouchDevice && (
        <div
          className="cursor-glow fixed top-0 left-0 w-[450px] h-[450px] rounded-full pointer-events-none z-0 transition-transform duration-150 ease-out"
          style={{ transform: `translate3d(${mousePos.x - 225}px, ${mousePos.y - 225}px, 0)` }}
        />
      )}

      <Navbar pageType="upload" />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12 sm:py-16">
        {/* Hero text */}
        <div className="flex flex-col items-center text-center mb-12 max-w-xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-accent to-brand-accentViolet shadow-[0_0_20px_rgba(99,102,241,0.25)] mb-5">
            <Database className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-brand-text mb-3">
            How do you want to create your dataset?
          </h1>
          <p className="text-sm text-brand-textMuted font-medium leading-relaxed">
            Choose the method that fits your workflow. You can always add more datasets later.
          </p>
        </div>

        {/* Option Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full max-w-2xl">
          {options.map((opt) => {
            const isSelected = selected === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt)}
                className={`group relative flex flex-col items-start p-6 rounded-2xl border text-left transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-accent/40 ${
                  isSelected
                    ? 'border-brand-accent bg-brand-accent/8 shadow-[0_0_30px_rgba(99,102,241,0.15)] scale-[1.02]'
                    : 'border-brand-border bg-brand-card hover:border-brand-accent/50 hover:bg-brand-input hover:shadow-[0_0_20px_rgba(99,102,241,0.07)] hover:scale-[1.01]'
                }`}
              >
                {/* Badge */}
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border mb-5 select-none tracking-wide ${opt.badgeColor}`}>
                  {opt.badge}
                </span>

                {/* Icon */}
                <div className={`p-3 rounded-xl mb-5 transition-colors ${
                  isSelected ? 'bg-brand-accent text-white' : 'bg-brand-border/50 text-brand-textMuted group-hover:bg-brand-accent/15 group-hover:text-brand-accent'
                }`}>
                  {opt.icon}
                </div>

                {/* Text */}
                <h3 className={`text-base font-bold mb-2 transition-colors ${isSelected ? 'text-brand-accent' : 'text-brand-text group-hover:text-brand-accent'}`}>
                  {opt.title}
                </h3>
                <p className="text-xs text-brand-textMuted leading-relaxed font-medium flex-1">
                  {opt.description}
                </p>

                {/* Arrow CTA */}
                <div className={`flex items-center gap-1 text-[11px] font-bold mt-5 transition-colors ${isSelected ? 'text-brand-accent' : 'text-brand-textMuted group-hover:text-brand-accent'}`}>
                  {isSelected ? 'Opening…' : 'Get started'}
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>

                {/* Selection shimmer ring */}
                {isSelected && (
                  <div className="absolute inset-0 rounded-2xl ring-2 ring-brand-accent/60 pointer-events-none" />
                )}
              </button>
            );
          })}
        </div>

        {/* Sparkle footnote */}
        <p className="flex items-center gap-1.5 text-[11px] text-brand-textMuted/60 font-semibold mt-10 select-none">
          <Sparkles className="h-3.5 w-3.5 text-brand-accent/50" />
          All datasets are processed locally in your browser session.
        </p>
      </main>
    </div>
  );
}
