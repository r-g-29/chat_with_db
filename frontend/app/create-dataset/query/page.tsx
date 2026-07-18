'use strict';
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Terminal, ArrowRight, Loader2, Database, CheckCircle2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/Button';

export default function CreateDatasetQueryPage() {
  const router = useRouter();
  const [databaseName, setDatabaseName] = useState('');
  const [queryContent, setQueryContent] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!databaseName.trim() || !queryContent.trim() || isProcessing) return;

    setIsProcessing(true);

    // Mock processing step
    setTimeout(() => {
      setIsSuccess(true);
      
      const newName = databaseName.trim();
      const newDataset = {
        id: newName.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now(),
        name: newName,
        type: 'SQL DB',
        format: 'sql',
        status: 'ready',
        createdAt: new Date().toISOString(),
      };
      
      try {
        const raw = localStorage.getItem('promptql_datasets');
        const list = raw ? JSON.parse(raw) : [];
        list.push(newDataset);
        localStorage.setItem('promptql_datasets', JSON.stringify(list));
      } catch { /* ignore */ }

      // Redirect back to dashboard after success
      setTimeout(() => router.push('/dashboard'), 1500);
    }, 1500);
  };

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen relative overflow-hidden">
      <Navbar pageType="upload" />

      <main className="relative z-10 flex-1 flex flex-col items-center px-4 py-8 sm:py-12 max-w-3xl mx-auto w-full">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8 self-start w-full border-b border-brand-border/60 pb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-[0_0_20px_rgba(56,189,248,0.2)]">
            <Terminal className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-brand-text">
              Build with a Query
            </h1>
            <p className="text-sm text-brand-textMuted font-medium leading-relaxed">
              Paste your SQL schema or DDL queries directly to build your database instantly.
            </p>
          </div>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-6">
          
          <div className="flex flex-col gap-2">
            <label htmlFor="dbname" className="text-sm font-bold text-brand-text">
              Database Name
            </label>
            <input
              id="dbname"
              type="text"
              value={databaseName}
              onChange={(e) => setDatabaseName(e.target.value)}
              disabled={isProcessing || isSuccess}
              placeholder="e.g. Production Schema"
              className="px-4 py-3 rounded-xl border border-brand-border bg-brand-input text-brand-text font-medium placeholder:text-brand-textMuted/50 focus:outline-none focus:ring-2 focus:ring-sky-500/40 transition-shadow disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="query" className="text-sm font-bold text-brand-text">
              SQL Query / DDL
            </label>
            <textarea
              id="query"
              value={queryContent}
              onChange={(e) => setQueryContent(e.target.value)}
              disabled={isProcessing || isSuccess}
              placeholder="CREATE TABLE users ( id SERIAL PRIMARY KEY, ... );"
              className="px-4 py-3 rounded-xl border border-brand-border bg-brand-input text-brand-text font-mono text-xs leading-relaxed placeholder:text-brand-textMuted/50 focus:outline-none focus:ring-2 focus:ring-sky-500/40 min-h-[250px] resize-y transition-shadow disabled:opacity-50"
            />
          </div>

          {/* Submit Action */}
          <div className="flex items-center justify-between pt-4 border-t border-brand-border/60">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/create-dataset')}
              disabled={isProcessing || isSuccess}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={!databaseName.trim() || !queryContent.trim() || isProcessing || isSuccess}
              className={`flex items-center gap-2 min-w-[140px] justify-center transition-all ${
                isSuccess ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-transparent' : 'bg-sky-500 hover:bg-sky-600 text-white border-transparent'
              }`}
            >
              {isSuccess ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Created!
                </>
              ) : isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing...
                </>
              ) : (
                <>
                  Build Database <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </form>

      </main>
    </div>
  );
}
