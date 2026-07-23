'use strict';

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Database, Menu, X, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/lib/auth-context';

interface NavbarProps {
  pageType?: 'landing' | 'login' | 'upload';
}

export function Navbar({ pageType = 'landing' }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isAuthenticated } = useAuth();

  const toggleMobileMenu = () => setMobileMenuOpen(!mobileMenuOpen);

  return (
    <nav className="sticky top-0 z-50 border-b border-brand-border bg-brand-bg/85 backdrop-blur-md transition-all duration-200">
      <div className={`px-4 sm:px-6 lg:px-8 ${pageType === 'landing' ? 'max-w-7xl mx-auto' : 'w-full'}`}>
        <div className="flex items-center justify-between h-16">
          {/* Logo (Left) */}
          <Link href="/" className="flex items-center gap-2 select-none group shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-accent to-brand-accentViolet shadow-[0_0_15px_rgba(99,102,241,0.2)] group-hover:shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-all">
              <Database className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-brand-text">
              PromptQL
            </span>
          </Link>

          {/* Links (Center) - Only on Landing Page */}
          {pageType === 'landing' && (
            <div className="hidden md:flex items-center gap-8">
              <a href="#features" className="text-sm font-medium text-brand-textMuted hover:text-brand-text transition-colors">
                Features
              </a>
              <a href="#demo" className="text-sm font-medium text-brand-textMuted hover:text-brand-text transition-colors">
                Interactive Demo
              </a>
              <a href="#security" className="text-sm font-medium text-brand-textMuted hover:text-brand-text transition-colors">
                Security
              </a>
            </div>
          )}

          {/* Actions (Right) */}
          <div className="hidden md:flex items-center gap-4">
            <ThemeToggle />

            {pageType === 'landing' && (
              <>
                {isAuthenticated ? (
                  <Link href="/dashboard">
                    <Button size="sm" variant="primary">
                      Go to Dashboard
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link href="/login?mode=signin" className="text-sm font-medium text-brand-textMuted hover:text-brand-text transition-colors px-3 py-2">
                      Sign In
                    </Link>
                    <Link href="/login?mode=signup">
                      <Button size="sm" variant="primary">
                        Sign Up
                      </Button>
                    </Link>
                  </>
                )}
              </>
            )}

            {pageType === 'upload' && (
              <Link href="/">
                <Button size="sm" variant="secondary" className="flex items-center gap-1">
                  <ChevronLeft className="h-4 w-4" /> Back to Home
                </Button>
              </Link>
            )}

            {pageType === 'login' && (
              <Link href="/">
                <Button size="sm" variant="secondary" className="flex items-center gap-1">
                  <ChevronLeft className="h-4 w-4" /> Back to Home
                </Button>
              </Link>
            )}
          </div>

          {/* Mobile hamburger menu trigger (Tablet & Mobile width) */}
          <div className="flex md:hidden items-center gap-3">
            <ThemeToggle />
            <button
              type="button"
              onClick={toggleMobileMenu}
              className="p-2 rounded-lg border border-brand-border bg-brand-card text-brand-textMuted hover:text-brand-text transition-all focus:outline-none"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer (with native CSS transition height) */}
      <div
        className={`md:hidden border-t border-brand-border bg-brand-card overflow-hidden transition-all duration-300 ease-in-out ${
          mobileMenuOpen ? 'max-h-[350px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
        }`}
      >
        <div className="px-4 pt-3 pb-6 space-y-4">
          {pageType === 'landing' && (
            <div className="flex flex-col gap-3">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm font-medium text-brand-textMuted hover:text-brand-text py-2 transition-colors border-b border-brand-borderMuted"
              >
                Features
              </a>
              <a
                href="#demo"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm font-medium text-brand-textMuted hover:text-brand-text py-2 transition-colors border-b border-brand-borderMuted"
              >
                Interactive Demo
              </a>
              <a
                href="#security"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm font-medium text-brand-textMuted hover:text-brand-text py-2 transition-colors border-b border-brand-borderMuted"
              >
                Security
              </a>

              
              <div className="flex flex-col gap-2 pt-2">
                <Link href="/login?mode=signin" onClick={() => setMobileMenuOpen(false)} className="w-full">
                  <Button variant="secondary" className="w-full justify-center">
                    Sign In
                  </Button>
                </Link>
                <Link href="/login?mode=signup" onClick={() => setMobileMenuOpen(false)} className="w-full">
                  <Button variant="primary" className="w-full justify-center">
                    Sign Up
                  </Button>
                </Link>
              </div>
            </div>
          )}

          {pageType === 'upload' && (
            <Link href="/" onClick={() => setMobileMenuOpen(false)} className="block w-full">
              <Button variant="secondary" className="w-full justify-center gap-1.5">
                <ChevronLeft className="h-4.5 w-4.5" /> Back to Home
              </Button>
            </Link>
          )}

          {pageType === 'login' && (
            <Link href="/" onClick={() => setMobileMenuOpen(false)} className="block w-full">
              <Button variant="secondary" className="w-full justify-center gap-1.5">
                <ChevronLeft className="h-4.5 w-4.5" /> Back to Home
              </Button>
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
