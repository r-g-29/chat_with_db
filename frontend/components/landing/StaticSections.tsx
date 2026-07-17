'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import { Database, Cpu, ShieldCheck, ChevronRight, CheckCircle } from 'lucide-react';

export function FeatureSection() {
  return (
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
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
  );
}

export function SecuritySection() {
  return (
    <section id="security" className="py-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-6 text-emerald-600 dark:text-emerald-400 shrink-0">
        <ShieldCheck className="h-6 w-6" />
      </div>
      <h3 className="text-xl sm:text-2xl font-bold text-brand-text mb-3">Enterprise Grade Data Isolation</h3>
      <p className="text-brand-textMuted max-w-xl mx-auto mb-8 text-xs sm:text-sm leading-relaxed">
        Your source credentials are encrypted at rest. DataChat operates in read-only mode, meaning it cannot modify, overwrite, or delete any of your database records.
      </p>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 text-xs text-brand-textMuted font-medium">
        <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" /> Read-Only Access Only</span>
        <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" /> AES-256 Encryption</span>
        <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" /> SOC2 Compliant</span>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-brand-border bg-brand-card/50 py-12 transition-all duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-2 select-none">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-gradient-to-br from-brand-accent to-brand-accentViolet">
            <Database className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-bold text-brand-text tracking-tight">DataChat</span>
        </div>

        <p className="text-xs text-brand-textMuted">
          &copy; 2026 DataChat Inc. All rights reserved.
        </p>

        <div className="flex items-center gap-6 text-xs text-brand-textMuted">
          <a href="#" className="hover:text-brand-text transition-colors">Privacy Policy</a>
          <a href="#" className="hover:text-brand-text transition-colors">Terms of Service</a>
          <a href="#" className="hover:text-brand-text transition-colors">Security Details</a>
        </div>
      </div>
    </footer>
  );
}
