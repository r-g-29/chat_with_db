'use strict';

'use client';

import React, { useState, useRef, useEffect } from 'react';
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
  Server,
  FileCode2,
  Trash2
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Navbar } from '@/components/Navbar';
import { uploadDataset, pollDatasetStatus, getDatasets } from '@/lib/api';
import { ProtectedRoute } from '@/components/ProtectedRoute';

type SourceType = 'sql' | 'nosql' | 'csv';
type SyncStatus = 'idle' | 'uploading' | 'processing' | 'success' | 'failed';

export default function UploadPage() {
  return (
    <ProtectedRoute>
      <UploadPageContent />
    </ProtectedRoute>
  );
}

function UploadPageContent() {
  const router = useRouter();

  // Form states
  const [datasetName, setDatasetName] = useState('');
  const [selectedSource, setSelectedSource] = useState<SourceType>('csv');

  // File states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync / Processing states
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [createdId, setCreatedId] = useState('');

  // Has existing datasets (for "Back to my datasets" banner)
  const [hasDatasets, setHasDatasets] = useState(false);

  // Polling ref — holds the interval ID so we can cancel it
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load dataset count on mount to show/hide "back to my datasets" banner
  useEffect(() => {
    getDatasets()
      .then((datasets) => setHasDatasets(datasets.length > 0))
      .catch(() => {}); // silently ignore if not authenticated yet
  }, []);

  // Clean up polling interval on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  // Drag and drop event handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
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
      const isValid =
        (selectedSource === 'sql' && ['sql', 'sqlite', 'db', 'dump'].includes(extension || '')) ||
        (selectedSource === 'nosql' && ['json', 'bson', 'ndjson'].includes(extension || '')) ||
        (selectedSource === 'csv' && ['csv', 'xlsx', 'xls'].includes(extension || ''));

      if (isValid) {
        setSelectedFile(file);
        setFormError('');
        if (!datasetName) {
          const cleanName = file.name.substring(0, file.name.lastIndexOf('.')).replace(/[-_]/g, ' ');
          setDatasetName(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
        }
      } else {
        setFormError(`Please upload a valid ${selectedSource === 'sql' ? 'SQL' : selectedSource === 'nosql' ? 'JSON/BSON' : 'CSV/Excel'} file.`);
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

  // Append a log line helper
  const appendLog = (line: string) => {
    setLogs(prev => [...prev, line]);
  };

  // Real upload + polling
  const startProcessing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!datasetName.trim()) {
      setFormError('Please enter a name for this dataset.');
      return;
    }

    if (!selectedFile) {
      setFormError(`Please select or drop a ${selectedSource === 'sql' ? 'SQL' : selectedSource === 'nosql' ? 'JSON/NoSQL' : 'CSV/Excel'} file to upload.`);
      return;
    }

    setSyncStatus('uploading');
    setLogs(['Initiating workspace synchronization...']);

    let datasetId: string;
    try {
      appendLog(`Uploading file: "${selectedFile.name}" (${(selectedFile.size / 1024).toFixed(1)} KB)`);
      const response = await uploadDataset(selectedFile, selectedSource, datasetName.trim());
      datasetId = response.dataset_id;
      appendLog('File upload successful. Processing started...');
      setSyncStatus('processing');
    } catch (err: any) {
      setSyncStatus('failed');
      setFormError(err?.message ?? 'Upload failed. Please try again.');
      setLogs(prev => [...prev, `Upload error: ${err?.message ?? 'Unknown error'}`]);
      return;
    }

    // Begin polling status every 2.5 seconds
    appendLog('Inspecting schema and generating mappings...');

    pollIntervalRef.current = setInterval(async () => {
      try {
        const status = await pollDatasetStatus(datasetId);

        if (status.status === 'ready') {
          clearInterval(pollIntervalRef.current!);
          pollIntervalRef.current = null;
          setSyncStatus('success');
          setCreatedId(datasetId);
          appendLog('Schema inspection complete.');
          appendLog('Vector embeddings generated.');
          appendLog('PromptQL Workspace is ready for querying!');
        } else if (status.status === 'failed') {
          clearInterval(pollIntervalRef.current!);
          pollIntervalRef.current = null;
          setSyncStatus('failed');
          const msg = status.message ?? 'Processing failed. Please try uploading the file again.';
          appendLog(`Error: ${msg}`);
          setFormError(msg);
        }
        // else still 'processing' — keep polling
      } catch (err: any) {
        // Network glitch during poll — don't abort, keep trying
        appendLog(`Status check error: ${err?.message ?? 'Retrying...'}`);
      }
    }, 2500);
  };

  return (
    <div className="flex-1 flex flex-col bg-brand-bg text-brand-text min-h-screen transition-all duration-200">
      {/* Top Navbar */}
      <Navbar pageType="upload" />

      {/* Main Content Layout */}
      <main className="max-w-4xl mx-auto px-4 py-8 sm:py-12 w-full flex-1 flex flex-col gap-8 relative z-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Upload Dataset</h1>
          <p className="text-sm text-brand-textMuted font-medium">
            Select your dataset type, upload your file, and our semantic indexing engine will handle the rest.
          </p>
        </div>

        {/* "Back to my datasets" banner — shown only when the user already has datasets */}
        {hasDatasets && (
          <Link
            href="/dashboard"
            className="flex items-center justify-between p-4 rounded-xl border border-brand-accent/25 bg-brand-accent/5 hover:bg-brand-accent/10 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-brand-accent/15 text-brand-accent">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-brand-text">You already have a database or create database</p>
                <p className="text-xs text-brand-textMuted font-medium">Go back to your existing workspaces to start chatting.</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-brand-accent transition-transform group-hover:translate-x-1 shrink-0" />
          </Link>
        )}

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

              {/* 3 selectable cards */}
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
                  <span className="text-sm font-bold mb-1">SQL File</span>
                  <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                    Upload .sql, .sqlite, or .db files.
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
                  <span className="text-sm font-bold mb-1">NoSQL File</span>
                  <p className="text-[11px] text-brand-textMuted leading-relaxed font-medium">
                    Upload JSON or BSON collections.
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

          {/* Card 2: File Upload */}
          <Card className="border-brand-border bg-brand-card">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-bold">
                2. Upload File
              </CardTitle>
              <CardDescription className="text-xs">
                Drag and drop your file or browse local files.
              </CardDescription>
            </CardHeader>
            <CardContent>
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
                          {(selectedFile.size / 1024).toFixed(1)} KB &bull; File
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
                      accept={selectedSource === 'sql' ? '.sql,.sqlite,.db' : selectedSource === 'nosql' ? '.json,.bson' : '.csv,.xlsx,.xls'}
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    <UploadCloud className="h-10 w-10 text-brand-textMuted mb-3" />
                    <p className="text-sm font-semibold text-center mb-1">
                      Drag and drop file here, or <span className="text-brand-accent hover:underline">browse files</span>
                    </p>
                    <span className="text-xs text-brand-textMuted text-center font-medium">
                      Supports {selectedSource === 'sql' ? 'SQL, SQLite, DB' : selectedSource === 'nosql' ? 'JSON, BSON' : 'CSV, XLSX, XLS'}
                    </span>
                  </div>
                )}
              </div>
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
                  Analyze &amp; Upload Dataset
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
                  ) : syncStatus === 'failed' ? (
                    <AlertTriangle className="h-5.5 w-5.5 text-red-500" />
                  ) : (
                    <Loader2 className="h-5.5 w-5.5 text-brand-accent animate-spin" />
                  )}
                  {syncStatus === 'success'
                    ? 'Workspace Synchronized!'
                    : syncStatus === 'failed'
                    ? 'Processing Failed'
                    : 'Processing dataset metadata...'}
                </CardTitle>
                <Badge variant={syncStatus === 'success' ? 'success' : syncStatus === 'failed' ? 'default' : 'default'} className="w-fit">
                  {syncStatus === 'uploading' && 'Uploading'}
                  {syncStatus === 'processing' && 'Processing'}
                  {syncStatus === 'success' && 'Ready'}
                  {syncStatus === 'failed' && 'Failed'}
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
                {syncStatus !== 'success' && syncStatus !== 'failed' && (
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
                  onClick={() => router.push(`/chat/${createdId}`)}
                  variant="primary"
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 shadow-[0_0_20px_rgba(16,185,129,0.15)] hover:shadow-[0_0_25px_rgba(16,185,129,0.3)] border-transparent hover:brightness-110 min-h-[44px]"
                >
                  Enter Chat Workspace
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardFooter>
            )}

            {syncStatus === 'failed' && (
              <CardFooter className="pb-6 pt-2">
                <Button
                  onClick={() => {
                    setSyncStatus('idle');
                    setLogs([]);
                    setFormError('');
                  }}
                  variant="secondary"
                  className="w-full min-h-[44px]"
                >
                  Try Again
                </Button>
              </CardFooter>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}
