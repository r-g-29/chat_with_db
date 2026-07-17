'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight, Flame } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';
import { DemoSection } from '@/components/landing/DemoSection';
import { FeatureSection, SecuritySection, Footer } from '@/components/landing/StaticSections';
import { demoQuestions } from '@/components/landing/demoData';

type Message = { sender: 'user' | 'assistant'; text: string; sql?: string; table?: Array<Record<string, string | number>> };

export default function LandingPage() {
  const [activeTab, setActiveTab] = useState('sales');
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const autoPlayIndexRef = useRef(0);
  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches);
    const mqListener = (e: MediaQueryListEvent) => setIsTouchDevice(e.matches);
    mq.addEventListener('change', mqListener);
    if (mq.matches) return () => mq.removeEventListener('change', mqListener);

    const onMouseMove = (e: MouseEvent) => { targetPosRef.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('mousemove', onMouseMove);

    const tick = () => {
      const t = targetPosRef.current, c = currentPosRef.current;
      c.x += (t.x - c.x) * 0.08;
      c.y += (t.y - c.y) * 0.08;
      setMousePos({ x: c.x, y: c.y });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      mq.removeEventListener('change', mqListener);
      window.removeEventListener('mousemove', onMouseMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerDemo = (id: string) => {
    const idx = demoQuestions.findIndex(q => q.id === id);
    if (idx !== -1) autoPlayIndexRef.current = idx;
    const demo = demoQuestions.find(q => q.id === id);
    if (!demo) return;
    setActiveTab(id);
    setIsTyping(true);
    setMessages([]);
    setTimeout(() => {
      setMessages([{ sender: 'user', text: demo.question }]);
      setTimeout(() => {
        setIsTyping(false);
        setMessages(prev => [...prev, { sender: 'assistant', text: demo.answer, sql: demo.sql, table: demo.table }]);
      }, 1200);
    }, 300);
  };

  useEffect(() => { triggerDemo('sales'); }, []);

  useEffect(() => {
    if (!isAutoPlaying) return;
    const id = setInterval(() => {
      const next = (autoPlayIndexRef.current + 1) % demoQuestions.length;
      autoPlayIndexRef.current = next;
      triggerDemo(demoQuestions[next].id);
    }, 5000);
    return () => clearInterval(id);
  }, [isAutoPlaying]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;
    setIsAutoPlaying(false);
    const text = inputValue;
    setInputValue('');
    setMessages(prev => [...prev, { sender: 'user', text }]);
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setMessages(prev => [...prev, {
        sender: 'assistant',
        text: "Here is a mock response — the live database connection is not active in this sandbox.",
        sql: `SELECT * FROM dataset WHERE query LIKE '%${text.slice(0, 20)}%' LIMIT 5;`,
        table: [{ ID: 101, Name: "Example Row A", Value: "$4,250.00", Status: "Verified" }]
      }]);
    }, 1000);
  };

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen relative overflow-hidden">
      {!isTouchDevice && (
        <div
          id="cursor-glow"
          className="cursor-glow fixed top-0 left-0 w-[450px] h-[450px] rounded-full pointer-events-none z-0"
          style={{ transform: `translate3d(${mousePos.x - 225}px, ${mousePos.y - 225}px, 0)` }}
        />
      )}

      <div
        className="fixed inset-0 pointer-events-none z-0 select-none opacity-50"
        style={{
          backgroundImage: 'linear-gradient(to right, var(--brand-grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--brand-grid-line) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: isTouchDevice
            ? 'radial-gradient(circle 350px at 50% 30%, black, transparent 80%)'
            : `radial-gradient(circle 250px at ${mousePos.x}px ${mousePos.y}px, black, transparent)`,
          WebkitMaskImage: isTouchDevice
            ? 'radial-gradient(circle 350px at 50% 30%, black, transparent 80%)'
            : `radial-gradient(circle 250px at ${mousePos.x}px ${mousePos.y}px, black, transparent)`,
        }}
      />

      <Navbar pageType="landing" />

      <section className="relative overflow-hidden pt-12 pb-16 md:pt-24 md:pb-24">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-brand-accent/10 rounded-full blur-[130px] pointer-events-none" />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <Badge variant="default" className="mb-6 py-1 px-3 border-brand-accent/35 text-brand-accent dark:text-indigo-200">
            <Flame className="w-3.5 h-3.5 text-orange-500 mr-1.5 fill-orange-500" />
            Empowering Teams with AI Data Analytics
          </Badge>
          <h1 className="text-3xl sm:text-6xl font-extrabold tracking-tight text-brand-text mb-6 leading-[1.15] max-w-4xl mx-auto">
            Chat with your database.{' '}
            <span className="bg-gradient-to-r from-brand-accent via-indigo-500 to-brand-accentViolet bg-clip-text text-transparent">
              No SQL required.
            </span>
          </h1>
          <p className="text-base sm:text-lg text-brand-textMuted max-w-2xl mx-auto mb-10 leading-relaxed">
            Upload databases, warehouse tables, or spreadsheets. Ask complex business queries in plain English and get visualized results instantly.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
            <Link href="/upload" className="w-full sm:w-auto">
              <Button size="lg" variant="primary" className="w-full sm:w-auto flex items-center justify-center gap-2 group min-h-[44px]">
                Connect Database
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

      <DemoSection
        demoQuestions={demoQuestions}
        activeTab={activeTab}
        messages={messages}
        isTyping={isTyping}
        inputValue={inputValue}
        setInputValue={setInputValue}
        onTabClick={(id) => { setIsAutoPlaying(false); triggerDemo(id); }}
        onSubmit={handleSubmit}
      />

      <FeatureSection />
      <SecuritySection />
      <Footer />
    </div>
  );
}
