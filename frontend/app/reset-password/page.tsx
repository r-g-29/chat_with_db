'use client';

import React, { useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, Lock, Eye, EyeOff, Database, AlertTriangle, ChevronLeft, Hash } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardContent, CardFooter } from '@/components/ui/Card';
import { Navbar } from '@/components/Navbar';
import { authResetPassword } from '@/lib/api';

/**
 * /reset-password
 *
 * NOTE for backend team: This page currently implements the OTP-based reset
 * flow (email + 6-digit OTP + new password). If your Supabase project's
 * password reset template is link-based rather than OTP-based, the OTP field
 * can be removed and this page updated to only collect the new password (with
 * the token coming from the URL query param that Supabase appends to the reset
 * link). Please confirm the reset flow with the backend team before deploying.
 */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex flex-col min-h-screen bg-brand-bg items-center justify-center text-brand-textMuted text-sm font-semibold select-none">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-brand-accent animate-pulse" />
          <span>Loading...</span>
        </div>
      </div>
    }>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<{
    email?: string;
    otp?: string;
    newPassword?: string;
    confirmPassword?: string;
    general?: string;
  }>({});
  const [isLoading, setIsLoading] = useState(false);

  const validate = () => {
    const errs: typeof errors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email) {
      errs.email = 'Email address is required';
    } else if (!emailRegex.test(email)) {
      errs.email = 'Please enter a valid email address';
    }

    if (!otp) {
      errs.otp = 'Reset code is required';
    } else if (otp.length !== 6 || !/^\d{6}$/.test(otp)) {
      errs.otp = 'Please enter the 6-digit code from your email';
    }

    if (!newPassword) {
      errs.newPassword = 'New password is required';
    } else if (newPassword.length < 8) {
      errs.newPassword = 'Password must be at least 8 characters';
    }

    if (!confirmPassword) {
      errs.confirmPassword = 'Please confirm your new password';
    } else if (newPassword !== confirmPassword) {
      errs.confirmPassword = 'Passwords do not match';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    setErrors({});

    try {
      await authResetPassword({ email, otp, new_password: newPassword });
      router.push('/login?reset=success');
    } catch (err: any) {
      setErrors({
        general: err?.message ?? 'Something went wrong. Please check your reset code and try again.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-brand-bg text-brand-text relative overflow-hidden">
      {/* Decorative background glows */}
      <div className="absolute top-1/4 left-1/4 w-[300px] h-[300px] bg-brand-accent/5 rounded-full blur-[90px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[250px] h-[250px] bg-brand-accentViolet/5 rounded-full blur-[80px] pointer-events-none" />

      <Navbar pageType="login" />

      <main className="flex-1 flex items-center justify-center px-4 py-12 relative z-10">
        <Card className="w-full max-w-[440px] border-brand-border bg-brand-card/90 dark:bg-brand-card/95 backdrop-blur-md shadow-2xl px-6 sm:px-8 py-8 rounded-2xl">

          {/* Icon */}
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-accent to-brand-accentViolet mx-auto mb-4 shadow-[0_0_15px_rgba(99,102,241,0.25)] select-none">
            <Lock className="h-5 w-5 text-white" />
          </div>

          <div className="text-center mb-6 animate-slideFade select-none">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-brand-text">
              Set new password
            </h2>
            <p className="text-xs text-brand-textMuted mt-1.5 font-semibold leading-relaxed">
              Enter the 6-digit code from your reset email and choose a new password.
            </p>
          </div>

          <CardContent className="p-0">
            <form onSubmit={handleSubmit} className="space-y-4">
              {errors.general && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400 text-xs font-semibold animate-slideFade">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errors.general}</span>
                </div>
              )}

              <Input
                label="Email Address"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors(prev => ({ ...prev, email: undefined }));
                }}
                error={errors.email}
                className="rounded-full min-h-[44px]"
                leftIcon={<Mail className="h-4.5 w-4.5" />}
              />

              <Input
                label="Reset Code"
                type="text"
                inputMode="numeric"
                placeholder="123456"
                value={otp}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtp(val);
                  if (errors.otp) setErrors(prev => ({ ...prev, otp: undefined }));
                }}
                error={errors.otp}
                className="rounded-full min-h-[44px] font-mono tracking-widest"
                leftIcon={<Hash className="h-4.5 w-4.5" />}
              />

              <Input
                label="New Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errors.newPassword) setErrors(prev => ({ ...prev, newPassword: undefined }));
                }}
                error={errors.newPassword}
                className="rounded-full min-h-[44px]"
                leftIcon={<Lock className="h-4.5 w-4.5" />}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1.5 text-brand-textMuted hover:text-brand-text transition-colors cursor-pointer focus:outline-none"
                  >
                    {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                }
              />

              <Input
                label="Confirm New Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors(prev => ({ ...prev, confirmPassword: undefined }));
                }}
                error={errors.confirmPassword}
                className="rounded-full min-h-[44px]"
                leftIcon={<Lock className="h-4.5 w-4.5" />}
              />

              <Button
                type="submit"
                variant="primary"
                className="w-full min-h-[44px] rounded-full"
                isLoading={isLoading}
              >
                Reset Password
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
        </Card>
      </main>
    </div>
  );
}
