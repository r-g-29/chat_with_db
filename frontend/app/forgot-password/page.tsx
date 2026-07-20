'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { Mail, Database, AlertTriangle, CheckCircle, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardContent, CardFooter } from '@/components/ui/Card';
import { Navbar } from '@/components/Navbar';
import { authForgotPassword } from '@/lib/api';

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex flex-col min-h-screen bg-brand-bg items-center justify-center text-brand-textMuted text-sm font-semibold select-none">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-brand-accent animate-pulse" />
          <span>Loading...</span>
        </div>
      </div>
    }>
      <ForgotPasswordContent />
    </Suspense>
  );
}

function ForgotPasswordContent() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [generalError, setGeneralError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');
    setGeneralError('');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email) {
      setEmailError('Email address is required');
      return;
    }
    if (!emailRegex.test(email)) {
      setEmailError('Please enter a valid email address');
      return;
    }

    setIsLoading(true);
    try {
      await authForgotPassword(email);
    } catch {
      // Intentionally swallow — always show generic success for security
    } finally {
      setIsLoading(false);
      // Always show success regardless of response to avoid email enumeration
      setSubmitted(true);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-brand-bg text-brand-text relative overflow-hidden">
      {/* Decorative background glows */}
      <div className="absolute top-1/4 left-1/4 w-[300px] h-[300px] bg-brand-accent/5 rounded-full blur-[90px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[250px] h-[250px] bg-brand-accentViolet/5 rounded-full blur-[80px] pointer-events-none" />

      <Navbar pageType="login" />

      <main className="flex-1 flex items-center justify-center px-4 py-12 relative z-10">
        <Card className="w-full max-w-[420px] border-brand-border bg-brand-card/90 dark:bg-brand-card/95 backdrop-blur-md shadow-2xl px-6 sm:px-8 py-8 rounded-2xl">

          {/* Icon */}
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-accent to-brand-accentViolet mx-auto mb-4 shadow-[0_0_15px_rgba(99,102,241,0.25)] select-none">
            <Mail className="h-5 w-5 text-white" />
          </div>

          {submitted ? (
            /* Success state — always generic to avoid email enumeration */
            <div className="flex flex-col items-center text-center gap-4 animate-slideFade">
              <div className="h-12 w-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-500 dark:text-emerald-400">
                <CheckCircle className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-brand-text mb-2">Check your email</h2>
                <p className="text-xs text-brand-textMuted leading-relaxed font-medium max-w-[300px]">
                  If an account exists for <span className="font-bold text-brand-text">{email}</span>, we've sent password reset instructions to that address.
                </p>
              </div>
              <Link href="/login" className="w-full">
                <Button variant="secondary" className="w-full min-h-[44px] rounded-full flex items-center justify-center gap-2">
                  <ChevronLeft className="h-4 w-4" /> Back to Sign In
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center mb-6 animate-slideFade select-none">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-brand-text">
                  Reset your password
                </h2>
                <p className="text-xs text-brand-textMuted mt-1.5 font-semibold leading-relaxed">
                  Enter your email and we'll send you instructions to reset your password.
                </p>
              </div>

              <CardContent className="p-0">
                <form onSubmit={handleSubmit} className="space-y-4">
                  {generalError && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400 text-xs font-semibold">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{generalError}</span>
                    </div>
                  )}

                  <Input
                    label="Email Address"
                    type="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError('');
                    }}
                    error={emailError}
                    className="rounded-full min-h-[44px]"
                    leftIcon={<Mail className="h-4.5 w-4.5" />}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full min-h-[44px] rounded-full"
                    isLoading={isLoading}
                  >
                    Send Reset Instructions
                  </Button>
                </form>
              </CardContent>

              <CardFooter className="pb-0 pt-5 border-0 flex items-center justify-center">
                <Link
                  href="/login"
                  className="flex items-center gap-1.5 text-xs font-semibold text-brand-textMuted hover:text-brand-text transition-colors"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </Link>
              </CardFooter>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
