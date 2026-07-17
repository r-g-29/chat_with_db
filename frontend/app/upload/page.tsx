'use strict';

'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Database, 
  FileSpreadsheet, 
  Layers, 
  UploadCloud, 
  CheckCircle2, 
  Loader2, 
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  Server,
  KeyRound,
  FileCode2,
  Trash2
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';

type SourceType = 'sql' | 'nosql' | 'csv';
type SyncStatus = 'idle' | 'testing' | 'parsing' | 'indexing' | 'success' | 'failed';

export default function UploadPage() {
  const router = useRouter();
  
  // Form states
  const [datasetName, setDatasetName] = useState('');
  const [selectedSource, setSelectedSource] = useState<SourceType>('csv');
  
  // DB form states
  const [dbHost, setDbHost] = useState('');
  const [dbPort, setDbPort] = useState('');
  const [dbName, setDbName] = useState('');
  const [dbUser, setDbUser] = useState('');
  const [dbPass, setDbPass] = useState('');

  // File states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync / Processing states
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [createdId, setCreatedId] = useState('');

  // Drag and drop event handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (extension === 'csv' || extension === 'xlsx' || extension === 'xls') {
        setSelectedFile(file);
        setFormError('');
        if (!datasetName) {
          const cleanName = file.name.substring(0, file.name.lastIndexOf('.')).replace(/[-_]/g, ' ');
          setDatasetName(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
        }
      } else {
        setFormError('Please upload a valid CSV or Excel file.');
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setFormError('');
      if (!datasetName) {
        const cleanName = file.name.substring(0, file.name.lastIndexOf('.')).replace(/[-_]/g, ' ');
        setDatasetName(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
      }
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  // Launch Simulated Processing Log Engine
  const startProcessing = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!datasetName.trim()) {
      setFormError('Please enter a name for this dataset.');
      return;
    }

    if (selectedSource === 'csv' && !selectedFile) {
      setFormError('Please select or drop a CSV/Excel file to upload.');
      return;
    }

    if (selectedSource !== 'csv') {
      if (!dbHost || !dbPort || !dbName) {
        setFormError('Please fill out Host, Port, and Database Name.');
        return;
      }
    }

    // Begin processing
    setSyncStatus('testing');
    setLogs(['Initiating workspace synchronization...']);

    // Step 1: Connection/Upload
    setTimeout(() => {
      setSyncStatus('parsing');
      setLogs(prev => [
        ...prev,
        selectedSource === 'csv'
          ? `Uploading file: "${selectedFile?.name}" (${(selectedFile!.size / 1024).toFixed(1)} KB)`
          : `Connecting to database instance ${dbHost}:${dbPort}...`,
        selectedSource === 'csv'
          ? 'File upload successful. Parsing tabular records...'
          : 'Database connection established (read-only mode verified).'
      ]);

      // Step 2: Schema Inspecting
      setTimeout(() => {
        setSyncStatus('indexing');
        setLogs(prev => [
          ...prev,
          selectedSource === 'csv'
            ? 'CSV parsing completed. Found 1,280 records across 14 columns.'
            : 'Analyzing database catalog. Found 28 tables, 142 columns.',
          'Inspecting table schemas and primary key mappings...',
          'Generating natural language vector embeddings for database metadata...'
        ]);

        // Step 3: Success
        setTimeout(() => {
          setSyncStatus('success');

          const finalName = datasetName || selectedFile?.name || dbName || 'custom_db';
          const newId = finalName.toLowerCase().replace(/[^a-z0-9]/g, '_');
          
          const newDataset = {
            id: newId,
            name: finalName,
            type: selectedSource === 'csv' ? 'CSV File' : `${selectedSource === 'sql' ? 'SQL' : 'NoSQL'} DB`,
            format: selectedSource,
            status: 'ready' as const
          };

          const stored = localStorage.getItem('promptql_datasets');
          let list = [];
          if (stored) {
            try {
              list = JSON.parse(stored);
            } catch (err) {}
          }
          
          if (!list.some((d: any) => d.id === newId)) {
            list.push(newDataset);
            localStorage.setItem('promptql_datasets', JSON.stringify(list));
          }
          setCreatedId(newId);

          setLogs(prev => [
            ...prev,
            'Optimization indexes created.',
            'Vector schema registered successfully.',
            'DataChat Workspace is ready for querying!'
          ]);
        }, 1200);
      }, 1000);
    }, 800);
  };

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen transition-all duration-200">
      {/* Top Navbar */}
      <Navbar pageType="upload" />

      {/* Main Content Layout */}
      <main className="max-w-4xl mx-auto px-4 py-8 sm:py-12 w-full flex-1 flex flex-col gap-8 relative z-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Connect Dataset</h1>
          <p className="text-sm text-brand-textMuted font-medium">
            Select your dataset source, input credentials or upload files, and our semantic indexing engine will handle the rest.
          </p>
        </div>

        {/* Form Container */}
        <form onSubmit={startProcessing} className="space-y-6">
          {/* Card 1: Select Source Type */}
          <Card className="border-brand-border bg-brand-card">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-bold">1. Choose Dataset Source</CardTitle>
              <CardDescription className="text-xs">
                Specify a friendly name and select how your database is hosted.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Name Input */}
              <Input
                label="Dataset Workspace Name"
                placeholder="e.g. Q2 Customer Orders"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                disabled={syncStatus !== 'idle'}
                className="min-h-[44px]"
              />

              {/* 3 selectable cards (Vertical on mobile, side-by-side on tablet+) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                {/* SQL Database Connector Card */}
                <button
                  type="button"
                  disabled={syncStatus !== 'idle'}
                  onClick={() => {
                    setSelectedSource('sql');
                    setSelectedFile(null);
                    setFormError('');
                  }}
                  className={`flex flex-col items-start p-4 rounded-xl border text-left transition-all cursor-pointer select-none min-h-[140px] focus:outline-none focus:ring-2 focus:ring-brand-accent/50 ${
                    selectedSource === 'sql'
                      ? 'border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent shadow-[0_0_20px_rgba(99,102,241,0.08)]'
                      : 'border-brand-border bg-brand-input hover:border-brand-border/80 hover:bg-brand-card'
                  } disabled:opacity-50 disabled:pointer-events-none`}
                >
                  <div className={`p-2.5 rounded-lg mb-4 shrink-0 transition-colors ${
                    selectedSource === 'sql' ? 'bg-brand-accent text-white' : 'bg-brand-border text-brand-textMuted'
                  }`}>
                    <Server className="h-5.5 w-5.5" />
                  </div>
                  <span className="text-sm font-bold mb-1">SQL Database</span>
                  <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                    Connect PostgreSQL, MySQL, SQLite, or MSSQL.
                  </p>
                </button>

                {/* NoSQL Database Connector Card */}
                <button
                  type="button"
                  disabled={syncStatus !== 'idle'}
                  onClick={() => {
                    setSelectedSource('nosql');
                    setSelectedFile(null);
                    setFormError('');
                  }}
                  className={`flex flex-col items-start p-4 rounded-xl border text-left transition-all cursor-pointer select-none min-h-[140px] focus:outline-none focus:ring-2 focus:ring-brand-accent/50 ${
                    selectedSource === 'nosql'
                      ? 'border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent shadow-[0_0_20px_rgba(99,102,241,0.08)]'
                      : 'border-brand-border bg-brand-input hover:border-brand-border/80 hover:bg-brand-card'
                  } disabled:opacity-50 disabled:pointer-events-none`}
                >
                  <div className={`p-2.5 rounded-lg mb-4 shrink-0 transition-colors ${
                    selectedSource === 'nosql' ? 'bg-brand-accent text-white' : 'bg-brand-border text-brand-textMuted'
                  }`}>
                    <Layers className="h-5.5 w-5.5" />
                  </div>
                  <span className="text-sm font-bold mb-1">NoSQL Database</span>
                  <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                    Connect MongoDB, DynamoDB, or Document stores.
                  </p>
                </button>

                {/* CSV File Upload Connector Card */}
                <button
                  type="button"
                  disabled={syncStatus !== 'idle'}
                  onClick={() => {
                    setSelectedSource('csv');
                    setFormError('');
                  }}
                  className={`flex flex-col items-start p-4 rounded-xl border text-left transition-all cursor-pointer select-none min-h-[140px] focus:outline-none focus:ring-2 focus:ring-brand-accent/50 ${
                    selectedSource === 'csv'
                      ? 'border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent shadow-[0_0_20px_rgba(99,102,241,0.08)]'
                      : 'border-brand-border bg-brand-input hover:border-brand-border/80 hover:bg-brand-card'
                  } disabled:opacity-50 disabled:pointer-events-none`}
                >
                  <div className={`p-2.5 rounded-lg mb-4 shrink-0 transition-colors ${
                    selectedSource === 'csv' ? 'bg-brand-accent text-white' : 'bg-brand-border text-brand-textMuted'
                  }`}>
                    <FileSpreadsheet className="h-5.5 w-5.5" />
                  </div>
                  <span className="text-sm font-bold mb-1">CSV / Excel File</span>
                  <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                    Upload spreadsheets up to 100MB directly.
                  </p>
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Settings Inputs / File Upload */}
          <Card className="border-brand-border bg-brand-card">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-bold">
                {selectedSource === 'csv' ? '2. Upload Spreadsheets' : '2. Connection Settings'}
              </CardTitle>
              <CardDescription className="text-xs">
                {selectedSource === 'csv'
                  ? 'Drag and drop your spreadsheet or browse local files.'
                  : 'Enter the database read-only parameters. Credentials are encrypted.'
                }
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedSource === 'csv' ? (
                /* CSV Drag and Drop Zone */
                <div className="space-y-4">
                  {selectedFile ? (
                    /* Selected File View */
                    <div className="flex items-center justify-between p-4 rounded-xl border border-brand-border bg-brand-input transition-all duration-200">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="p-2.5 rounded-lg bg-brand-accent/15 text-brand-accent shrink-0">
                          <FileCode2 className="h-6 w-6" />
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-sm font-semibold truncate max-w-[200px] sm:max-w-md">
                            {selectedFile.name}
                          </p>
                          <span className="text-xs text-brand-textMuted font-medium block sm:inline">
                            {(selectedFile.size / 1024).toFixed(1)} KB &bull; Spreadsheet
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={removeFile}
                        disabled={syncStatus !== 'idle'}
                        className="p-2.5 text-brand-textMuted hover:text-red-500 hover:bg-brand-card rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
                      >
                        <Trash2 className="h-4.5 w-4.5" />
                      </button>
                    </div>
                  ) : (
                    /* Active Drag & Drop Area */
                    <div
                      onDragEnter={handleDrag}
                      onDragOver={handleDrag}
                      onDragLeave={handleDrag}
                      onDrop={handleDrop}
                      onClick={triggerFileSelect}
                      className={`flex flex-col items-center justify-center p-8 min-h-[200px] rounded-xl border-2 border-dashed transition-all cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-brand-accent/30 ${
                        dragActive
                          ? 'border-brand-accent bg-brand-accent/5'
                          : 'border-brand-border bg-brand-input/40 dark:bg-brand-input/20 hover:bg-brand-input/70 dark:hover:bg-brand-input/40 hover:border-brand-border/90'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                      <UploadCloud className="h-10 w-10 text-brand-textMuted mb-3" />
                      <p className="text-sm font-semibold text-center mb-1">
                        Drag and drop file here, or <span className="text-brand-accent hover:underline">browse files</span>
                      </p>
                      <span className="text-xs text-brand-textMuted text-center font-medium">
                        Supports CSV, XLSX, XLS up to 100MB
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                /* Database Connection inputs */
                <div className="space-y-4">
                  {/* Host and Port Layout (Stacks on mobile, row on tablet) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <Input
                        label="Database Host Address"
                        placeholder="e.g. db-instance.c7s.us-east-1.rds.amazonaws.com"
                        value={dbHost}
                        onChange={(e) => setDbHost(e.target.value)}
                        disabled={syncStatus !== 'idle'}
                        className="min-h-[44px]"
                      />
                    </div>
                    <div>
                      <Input
                        label="Port"
                        placeholder={selectedSource === 'sql' ? '5432' : '27017'}
                        value={dbPort}
                        onChange={(e) => setDbPort(e.target.value)}
                        disabled={syncStatus !== 'idle'}
                        className="min-h-[44px]"
                      />
                    </div>
                  </div>

                  {/* Schema DB Name and User Name (Stacks on mobile, row on tablet) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Database Name"
                      placeholder="e.g. production_sales_db"
                      value={dbName}
                      onChange={(e) => setDbName(e.target.value)}
                      disabled={syncStatus !== 'idle'}
                      className="min-h-[44px]"
                    />
                    <Input
                      label="Read-Only User"
                      placeholder="e.g. datachat_ro"
                      value={dbUser}
                      onChange={(e) => setDbUser(e.target.value)}
                      disabled={syncStatus !== 'idle'}
                      className="min-h-[44px]"
                    />
                  </div>

                  {/* Password Input */}
                  <div className="relative">
                    <Input
                      label="Connection Password"
                      type="password"
                      placeholder="••••••••••••••"
                      value={dbPass}
                      onChange={(e) => setDbPass(e.target.value)}
                      disabled={syncStatus !== 'idle'}
                      className="pr-10 min-h-[44px]"
                    />
                    <KeyRound className="absolute right-3.5 top-[39px] h-4.5 w-4.5 text-brand-textMuted/40 pointer-events-none" />
                  </div>
                </div>
              )}
            </CardContent>
            <CardFooter className="pb-6 pt-2 flex flex-col gap-4">
              {formError && (
                <div className="w-full flex items-center gap-2.5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400 text-xs font-semibold">
                  <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                  {formError}
                </div>
              )}

              {syncStatus === 'idle' && (
                <Button type="submit" variant="primary" className="w-full flex items-center justify-center gap-2 min-h-[44px]">
                  {selectedSource === 'csv' ? 'Analyze & Upload Dataset' : 'Test Connection & Index'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </CardFooter>
          </Card>
        </form>

        {/* Processing status area */}
        {syncStatus !== 'idle' && (
          <Card className="border-brand-border bg-brand-card relative overflow-hidden">
            {/* Pulsing indicator border */}
            {syncStatus !== 'success' && syncStatus !== 'failed' && (
              <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-brand-accent animate-pulse" />
            )}
            
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  {syncStatus === 'success' ? (
                    <CheckCircle2 className="h-5.5 w-5.5 text-emerald-500 dark:text-emerald-400" />
                  ) : (
                    <Loader2 className="h-5.5 w-5.5 text-brand-accent animate-spin" />
                  )}
                  {syncStatus === 'success' 
                    ? 'Workspace Synchronized!' 
                    : 'Processing dataset metadata...'
                  }
                </CardTitle>
                <Badge variant={syncStatus === 'success' ? 'success' : 'default'} className="w-fit">
                  {syncStatus === 'testing' && 'Testing Connection'}
                  {syncStatus === 'parsing' && 'Parsing Schema'}
                  {syncStatus === 'indexing' && 'Semantic Indexing'}
                  {syncStatus === 'success' && 'Ready'}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Analyzing dataset catalogs, building column mappings, and loading workspace embeddings.
              </CardDescription>
            </CardHeader>
            
            <CardContent>
              {/* Log output stream */}
              <div className="bg-[#0A0C11] dark:bg-[#0A0C11]/80 rounded-lg border border-brand-border/60 p-4 font-mono text-[11px] text-gray-300 dark:text-brand-textMuted space-y-2 max-h-[160px] overflow-y-auto leading-relaxed">
                {logs.map((log, index) => (
                  <div key={index} className="flex items-start gap-2">
                    <span className="text-brand-accent select-none font-bold">&gt;</span>
                    <span className="break-all">{log}</span>
                  </div>
                ))}
                {syncStatus !== 'success' && (
                  <div className="flex items-center gap-1.5 text-brand-text/60 italic font-semibold">
                    <Loader2 className="h-3 w-3 animate-spin text-brand-accent" />
                    <span>Processing...</span>
                  </div>
                )}
              </div>
            </CardContent>

            {syncStatus === 'success' && (
              <CardFooter className="pb-6 pt-2">
                <Button 
                  onClick={() => router.push(`/chat/${createdId || 'sales'}`)}
                  variant="primary" 
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 shadow-[0_0_20px_rgba(16,185,129,0.15)] hover:shadow-[0_0_25px_rgba(16,185,129,0.3)] border-transparent hover:brightness-110 min-h-[44px]"
                >
                  Enter Chat Workspace
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardFooter>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}
