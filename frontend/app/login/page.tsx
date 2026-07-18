'use strict';

'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail, Eye, EyeOff, Sparkles, ArrowRight, User, Database } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Navbar } from '@/components/Navbar';
import { OTPInput } from '@/components/ui/OTPInput';
import { getPostLoginRedirect, verifyOtp } from '@/lib/auth';
import { MOCK_CURRENT_USER } from '@/lib/mock-data';

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex flex-col min-h-screen bg-brand-bg items-center justify-center text-brand-textMuted text-sm font-semibold select-none">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-brand-accent animate-pulse" />
          <span>Loading Workspace...</span>
        </div>
      </div>
    }>
      <LoginPageContent />
    </Suspense>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modeParam = searchParams.get('mode');
  
  // Tab/Mode state
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [prevMode, setPrevMode] = useState<boolean | null>(null);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (modeParam === 'signup') {
      setIsLoginMode(false);
    } else if (modeParam === 'signin') {
      setIsLoginMode(true);
    }
    // Stabilize page mode before enabling swap transition triggers
    const timer = setTimeout(() => {
      hasMountedRef.current = true;
    }, 150);
    return () => clearTimeout(timer);
  }, [modeParam]);

  useEffect(() => {
    if (!hasMountedRef.current) return;
    setPrevMode(isLoginMode);
  }, [isLoginMode]);
  
  // Form input state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  // Validation and UI states
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; terms?: string }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  
  // OTP states
  const [authStep, setAuthStep] = useState<'form' | 'otp'>('form');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Cooldown timer for resend
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown(c => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Mouse positioning state for cursor-reactive glow
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(true);

  // Parallax ref and offset state
  const leftColumnRef = useRef<HTMLDivElement>(null);
  const [lookOffset, setLookOffset] = useState({ x: 0, y: 0 });

  // Cute interactive mascot states
  const [isAngry, setIsAngry] = useState(false);
  const [headHoverCount, setHeadHoverCount] = useState(0);
  const [isBlushing, setIsBlushing] = useState(false);
  const hoverResetTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleDoubleClickMascot = () => {
    setIsAngry(true);
    setTimeout(() => {
      setIsAngry(false);
    }, 3000);
  };

  const handleMouseEnterHead = () => {
    if (hoverResetTimeoutRef.current) {
      clearTimeout(hoverResetTimeoutRef.current);
      hoverResetTimeoutRef.current = null;
    }
    setHeadHoverCount((prev) => {
      const next = prev + 1;
      if (next > 2) {
        setIsBlushing(true);
      }
      return next;
    });
  };

  const handleMouseLeaveHead = () => {
    setIsBlushing(false);
    
    // Cooldown combo reset: reset hover taps if they do not hover back in 1.5 seconds
    hoverResetTimeoutRef.current = setTimeout(() => {
      setHeadHoverCount(0);
    }, 1500);
  };

  useEffect(() => {
    // Check if device is touch-based (pointer: coarse)
    const mediaQuery = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mediaQuery.matches);
    
    const listener = (e: MediaQueryListEvent) => {
      setIsTouchDevice(e.matches);
    };
    mediaQuery.addEventListener('change', listener);

    if (mediaQuery.matches) {
      return () => mediaQuery.removeEventListener('change', listener);
    }

    const handleGlobalMouseMove = (e: MouseEvent) => {
      // 1. Update coordinates for cursor spotlight glow
      setMousePos({ x: e.clientX, y: e.clientY });

      // 2. Calculate robot mascot parallax offsets
      if (leftColumnRef.current) {
        const colRect = leftColumnRef.current.getBoundingClientRect();
        const centerX = colRect.left + colRect.width / 2;
        const centerY = colRect.top + colRect.height / 2;
        const deltaX = e.clientX - centerX;
        const deltaY = e.clientY - centerY;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        
        const maxMove = 9; // maximum offset in pixels
        const ratio = Math.min(distance, 250) / 250; // normalized range
        
        setLookOffset({
          x: (deltaX / (distance || 1)) * maxMove * ratio,
          y: (deltaY / (distance || 1)) * maxMove * ratio,
        });
      }
    };

    const handleMouseLeave = () => {
      setLookOffset({ x: 0, y: 0 });
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      mediaQuery.removeEventListener('change', listener);
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  // Client-side validations
  const validateForm = () => {
    const tempErrors: typeof errors = {};
    let isValid = true;

    // Name validation (only in Signup mode)
    if (!isLoginMode) {
      if (!name.trim()) {
        tempErrors.name = 'Full name is required';
        isValid = false;
      }
    }

    // Email validation
    if (!email) {
      tempErrors.email = 'Email address is required';
      isValid = false;
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        tempErrors.email = 'Please enter a valid email address';
        isValid = false;
      }
    }

    // Password validation
    if (!password) {
      tempErrors.password = 'Password is required';
      isValid = false;
    } else if (password.length < 8) {
      tempErrors.password = 'Password must be at least 8 characters long';
      isValid = false;
    }

    // Terms validation (only in Signup mode)
    if (!isLoginMode) {
      if (!agreeTerms) {
        tempErrors.terms = 'You must agree to the Terms & Privacy Policy';
        isValid = false;
      }
    }

    setErrors(tempErrors);
    return isValid;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsLoading(true);
    
    // Simulate API connection & authentication triggering OTP
    setTimeout(() => {
      setIsLoading(false);
      setAuthStep('otp');
      setResendCooldown(30);
    }, 1500);
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (otpCode.length !== 6 || isVerifying) return;

    setIsVerifying(true);
    setOtpError('');
    
    const result = await verifyOtp(otpCode);
    setIsVerifying(false);

    if (result.success) {
      setAuthSuccess(true);
      // For signups, always go to upload database page. For logins, route based on existing datasets
      setTimeout(() => {
        const redirectPath = !isLoginMode ? '/upload' : getPostLoginRedirect(MOCK_CURRENT_USER);
        router.push(redirectPath);
      }, 1000);
    } else {
      setOtpError(result.error || 'Verification failed');
      setOtpCode(''); // reset to try again
    }
  };

  const handleResend = () => {
    if (resendCooldown > 0) return;
    setResendCooldown(30);
    setOtpError('');
    // In a real app, you would call your API to resend the email here
  };

  const toggleMode = () => {
    setIsLoginMode(!isLoginMode);
    setErrors({});
    setName('');
    setEmail('');
    setPassword('');
    setAgreeTerms(false);
    setAuthSuccess(false);
    setAuthStep('form');
    setOtpCode('');
    setOtpError('');
  };

  // Determine mascot animation class based on whether it is toggled or initial state
  let mascotAnimClass = '';
  if (prevMode !== null) {
    mascotAnimClass = isLoginMode ? 'animate-mascotToLeft' : 'animate-mascotToRight';
  } else {
    // Initial static positions (translates across full width on desktop)
    mascotAnimClass = isLoginMode ? 'lg:translate-x-0' : 'lg:translate-x-full';
  }

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-brand-bg text-brand-text relative overflow-hidden">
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

      {/* Decorative static layout glows (visible on mobile / touch as fallback) */}
      {isTouchDevice && (
        <>
          <div className="absolute top-1/4 left-1/4 w-[250px] h-[250px] bg-brand-accent/5 rounded-full blur-[80px] pointer-events-none" />
          <div className="absolute bottom-1/4 right-1/4 w-[250px] h-[250px] bg-brand-accentViolet/5 rounded-full blur-[80px] pointer-events-none" />
        </>
      )}

      {/* Top Navbar */}
      <Navbar pageType="login" />

      {/* Split-Screen Layout Body */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 flex items-center justify-center relative z-10">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center justify-center">
          
          {/* LEFT SIDE: Highly Interactive Levitating Mascot Robot Area */}
          <div 
            ref={leftColumnRef}
            onDoubleClick={handleDoubleClickMascot}
            className={`hidden lg:flex lg:col-span-6 flex-col items-center justify-center relative p-8 select-none min-h-[460px] cursor-pointer ${mascotAnimClass}`}
            title="Double-click me or hover my head!"
          >
            {/* Background glowing rings */}
            <div className="absolute w-[360px] h-[360px] border border-brand-accent/25 dark:border-brand-accent/12 rounded-full animate-pulse" />
            <div className="absolute w-[240px] h-[240px] border border-brand-accentViolet/20 dark:border-brand-accentViolet/10 rounded-full" />
            <div className="absolute w-[450px] h-[450px] bg-brand-accent/5 dark:bg-brand-accent/[0.03] rounded-full blur-[90px] pointer-events-none" />

            {/* Cute Interactive Speech Bubbles */}
            {isAngry && (
              <div 
                className="absolute top-[16px] left-[15%] bg-gradient-to-r from-red-500 to-rose-600 text-white text-[10px] sm:text-xs font-bold px-3 py-1.5 rounded-xl rounded-br-none shadow-lg shadow-red-500/25 animate-vibrate z-30 select-none"
                style={{ 
                  transform: `translate3d(${lookOffset.x * 0.8}px, ${lookOffset.y * 0.8}px, 0)`,
                  transition: 'transform 0.12s ease-out' 
                }}
              >
                Don't poke me! 😡
                <div className="absolute bottom-[-5px] right-3 w-2.5 h-2.5 bg-rose-600 rotate-45" />
              </div>
            )}


            {/* Float container applying overall micro-floating vertical loop */}
            <div className="relative z-10 w-[300px] h-[300px] flex items-center justify-center animate-hoverFloat">
              <svg className="w-full h-full filter drop-shadow-[0_10px_30px_rgba(99,102,241,0.18)]" viewBox="0 0 200 200" fill="none">
                
                {/* Plasma Jet Thruster Plume (Pulsing at bottom) */}
                <g className="animate-floatPulse">
                  <path d="M85 145 L100 175 L115 145 Z" fill="url(#plumeGrad)" opacity="0.8" />
                  <ellipse cx="100" cy="175" rx="8" ry="4" fill="#D946EF" />
                </g>
 
                {/* Torso Group (subtle tracking) */}
                <g 
                  style={{ 
                    transform: `translate3d(${lookOffset.x * 0.25}px, ${lookOffset.y * 0.25}px, 0)`,
                    transition: 'transform 0.18s ease-out' 
                  }}
                >
                  {/* Torso Main Frame */}
                  <path d="M65 105 L135 105 L125 145 L75 145 Z" fill="url(#bodyGrad)" stroke="var(--robot-stroke)" strokeWidth="2" />
                  {/* Torso Shoulder Armor */}
                  <rect x="58" y="102" width="12" height="12" rx="4" fill="var(--robot-metal-mid)" stroke="var(--robot-screen-border)" strokeWidth="1.2" />
                  <rect x="130" y="102" width="12" height="12" rx="4" fill="var(--robot-metal-mid)" stroke="var(--robot-screen-border)" strokeWidth="1.2" />
 
                  {/* Chest circular reactor frame */}
                  <circle cx="100" cy="125" r="18" fill="var(--robot-face-start)" stroke="var(--robot-stroke)" strokeWidth="2.5" />
                  <circle cx="100" cy="125" r="15" fill="url(#reactorGrad)" className="animate-pulse" />
 
                  {/* Stacked Database layer core inside chest */}
                  <g opacity="0.95">
                    <ellipse cx="100" cy="120" rx="9" ry="2.5" fill="var(--robot-face-end)" stroke="var(--robot-screen-border)" strokeWidth="1.2" />
                    <ellipse cx="100" cy="125" rx="9" ry="2.5" fill="var(--robot-face-end)" stroke="var(--robot-screen-border)" strokeWidth="1.2" />
                    <ellipse cx="100" cy="130" rx="9" ry="2.5" fill="var(--robot-face-end)" stroke="var(--robot-screen-border)" strokeWidth="1.2" />
                  </g>
                </g>
 
                {/* Floating Arms (out of body, hovering) */}
                <g
                  style={{ 
                    transform: `translate3d(${lookOffset.x * 0.4}px, ${lookOffset.y * 0.4}px, 0)`,
                    transition: 'transform 0.2s ease-out' 
                  }}
                >
                  {/* Left Floating Arm/Claw */}
                  <path d="M45 105 Q35 115 42 128" stroke="var(--robot-screen-border)" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="42" cy="128" r="3.5" fill="#8B5CF6" />
 
                  {/* Right Floating Arm/Claw */}
                  <path d="M155 105 Q165 115 158 128" stroke="var(--robot-screen-border)" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="158" cy="128" r="3.5" fill="#8B5CF6" />
                </g>
 
                {/* Magnetically Levitating Head Group (High tracking responsiveness) */}
                <g 
                  onMouseEnter={handleMouseEnterHead}
                  onMouseLeave={handleMouseLeaveHead}
                  className="cursor-pointer"
                  style={{ 
                    transform: `translate3d(${lookOffset.x * 0.75}px, ${lookOffset.y * 0.75}px, 0)`,
                    transition: 'transform 0.12s ease-out' 
                  }}
                >
                  {/* Levitating head base/connector (floating wire ring) */}
                  <ellipse cx="100" cy="95" rx="20" ry="3.5" fill="none" stroke="var(--robot-screen-border)" strokeWidth="1.5" strokeDasharray="3 2" className="animate-spin" style={{ animationDuration: '6s' }} />
 
                  {/* Main Head Helmet Shape */}
                  <rect x="52" y="45" width="96" height="44" rx="18" fill="url(#headGrad)" stroke="var(--robot-stroke)" strokeWidth="2" />
                  
                  {/* Antenna structure */}
                  <line x1="100" y1="45" x2="100" y2="35" stroke="var(--robot-screen-border)" strokeWidth="2" />
                  <circle cx="100" cy="32" r="4.5" fill="var(--robot-screen-border)" className="animate-pulse" />
                  <circle cx="100" cy="32" r="7" stroke="var(--robot-screen-border)" strokeWidth="0.5" className="animate-ping" style={{ animationDuration: '3s' }} />
 
                  {/* Side ears/sensors */}
                  <circle cx="49" cy="67" r="5" fill="var(--robot-metal-mid)" stroke="var(--robot-stroke)" strokeWidth="1.5" />
                  <circle cx="151" cy="67" r="5" fill="var(--robot-metal-mid)" stroke="var(--robot-stroke)" strokeWidth="1.5" />
 
                  {/* Screen Faceplate */}
                  <rect x="58" y="50" width="84" height="34" rx="12" fill="url(#faceGrad)" stroke="var(--robot-screen-border)" strokeWidth="0.8" />
                  {/* Glowing Animated Screen Eyes, Cheeks & Smile (Blinking and moving with cursor) */}
                  <g 
                    style={{ 
                      transform: `translate3d(${lookOffset.x * 0.45}px, ${lookOffset.y * 0.45}px, 0)`,
                      transition: 'transform 0.12s ease-out' 
                    }}
                  >
                    <g className="animate-eyeBlink">
                      <rect x="74" y="60" width="13" height="7" rx="3.5" fill={isAngry ? '#EF4444' : 'var(--robot-screen-border)'} />
                      <circle cx="77" cy="63.5" r="1.5" fill="#FFF" />
                      
                      <rect x="113" y="60" width="13" height="7" rx="3.5" fill={isAngry ? '#EF4444' : 'var(--robot-screen-border)'} />
                      <circle cx="116" cy="63.5" r="1.5" fill="#FFF" />
                    </g>
 
                    {/* Blush cheeks inside faceplate screen */}
                    {isBlushing && !isAngry && (
                      <g className="animate-pulse">
                        <ellipse cx="68" cy="74" rx="6" ry="3" fill="#F472B6" opacity="0.75" />
                        <ellipse cx="132" cy="74" rx="6" ry="3" fill="#F472B6" opacity="0.75" />
                      </g>
                    )}
 
                    {/* Cute smiling mouth when blushing */}
                    {isBlushing && !isAngry && (
                      <path 
                        d="M94 72 Q100 76 106 72" 
                        stroke="#FFF" 
                        strokeWidth="1.5" 
                        strokeLinecap="round" 
                        fill="none" 
                        className="animate-pulse" 
                      />
                    )}
 
                    {/* Angry eyebrows slanted inward & angry mouth */}
                    {isAngry && (
                      <g>
                        <rect x="71" y="54" width="16" height="2.5" rx="1" fill="#EF4444" transform="rotate(18 79 55)" />
                        <rect x="113" y="54" width="16" height="2.5" rx="1" fill="#EF4444" transform="rotate(-18 121 55)" />
                        
                        {/* Angry Frowning Mouth */}
                        <path 
                          d="M94 75 Q100 71 106 75" 
                          stroke="#EF4444" 
                          strokeWidth="1.5" 
                          strokeLinecap="round" 
                          fill="none" 
                        />
                      </g>
                    )}
                  </g>
 
                  {/* Grid overlay lines inside screen */}
                  <path d="M64 50 L64 84 M136 50 L136 84 M58 76 L142 76" stroke="var(--robot-stroke)" strokeWidth="0.5" opacity="0.35" />
                </g>
 
                {/* Defs/Gradients */}
                <defs>
                  <linearGradient id="headGrad" x1="52" y1="45" x2="148" y2="89" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--robot-metal-start)" />
                    <stop offset="0.6" stopColor="var(--robot-metal-mid)" />
                    <stop offset="1" stopColor="var(--robot-metal-end)" />
                  </linearGradient>
                  
                  <linearGradient id="faceGrad" x1="58" y1="50" x2="142" y2="84" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--robot-face-start)" />
                    <stop offset="1" stopColor="var(--robot-face-end)" />
                  </linearGradient>
                  
                  <linearGradient id="bodyGrad" x1="65" y1="105" x2="125" y2="145" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--robot-metal-start)" />
                    <stop offset="0.7" stopColor="var(--robot-metal-mid)" />
                    <stop offset="1" stopColor="var(--robot-metal-end)" />
                  </linearGradient>
 
                  <radialGradient id="reactorGrad" cx="100" cy="125" r="15" gradientUnits="userSpaceOnUse">
                    <stop stopColor={isAngry ? '#EF4444' : '#D946EF'} stopOpacity="0.55" />
                    <stop offset="0.7" stopColor={isAngry ? '#F59E0B' : '#6366F1'} stopOpacity="0.2" />
                    <stop offset="1" stopColor={isAngry ? '#F59E0B' : '#6366F1'} stopOpacity="0" />
                  </radialGradient>
 
                  <linearGradient id="plumeGrad" x1="100" y1="145" x2="100" y2="175" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--robot-screen-border)" stopOpacity="0.8" />
                    <stop offset="0.5" stopColor="#8B5CF6" stopOpacity="0.4" />
                    <stop offset="1" stopColor="#D946EF" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            {/* Dialogue Bubble 1 (User Prompt, Top Right, with Parallax lag) */}
            <div 
              className="absolute top-2 right-4 bg-brand-card/85 border border-brand-border backdrop-blur-md rounded-2xl rounded-tr-none p-4 shadow-xl max-w-[230px]"
              style={{ 
                transform: `translate3d(${lookOffset.x * 0.45}px, ${lookOffset.y * 0.45}px, 0)`,
                transition: 'transform 0.22s ease-out' 
              }}
            >
              <div className="flex gap-2 items-start">
                <span className="text-[10px] bg-brand-accent/20 text-indigo-400 font-bold px-1.5 py-0.5 rounded uppercase select-none mt-0.5">Prompt</span>
                <p className="text-[11px] font-medium text-brand-text leading-relaxed">
                  "Hi! Can you find our top 3 categories by sales?"
                </p>
              </div>
            </div>

            {/* Dialogue Bubble 2 (AI Response, Bottom Left, with Parallax lag) */}
            <div 
              className="absolute bottom-6 left-4 bg-brand-card/85 border border-brand-accent/30 backdrop-blur-md rounded-2xl rounded-bl-none p-4 shadow-xl max-w-[260px]"
              style={{ 
                transform: `translate3d(${lookOffset.x * 0.35}px, ${lookOffset.y * 0.35}px, 0)`,
                transition: 'transform 0.25s ease-out' 
              }}
            >
              <div className="flex gap-2 items-start">
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 font-bold px-1.5 py-0.5 rounded uppercase select-none mt-0.5">Response</span>
                <p className="text-[11px] font-medium text-brand-text/90 leading-relaxed">
                  "Sure! Electronics led with $124.5k, followed by Apparel ($89.2k)."
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT SIDE: The Authentication Form */}
          <div className={`col-span-1 lg:col-span-6 flex flex-col justify-center items-center py-6 transition-swap ${isLoginMode ? 'lg:translate-x-0' : 'lg:-translate-x-full'}`}>
            <Card className="w-full max-w-[460px] border-brand-border bg-brand-card/90 dark:bg-brand-card/95 backdrop-blur-md shadow-2xl relative overflow-visible px-6 sm:px-8 py-8 rounded-2xl transition-all duration-200">
              
              {/* Circular Logo at the top */}
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-accent to-brand-accentViolet mx-auto mb-4 shadow-[0_0_15px_rgba(99,102,241,0.25)] select-none">
                <Database className="h-5.5 w-5.5 text-white" />
              </div>

              {/* Title Header with Slide/Fade Transition */}
              <div key={authStep === 'otp' ? 'otp-head' : (isLoginMode ? 'login-head' : 'signup-head')} className="animate-slideFade select-none">
                {authStep === 'otp' ? (
                  <>
                    <h2 className="text-xl sm:text-2xl text-center font-extrabold tracking-tight text-brand-text">
                      Check your email
                    </h2>
                    <p className="text-xs text-brand-textMuted text-center mt-1.5 mb-6 font-semibold">
                      We sent a 6-digit code to <span className="font-bold text-brand-text">{email || 'your email'}</span>
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-xl sm:text-2xl text-center font-extrabold tracking-tight text-brand-text">
                      Welcome to <span className="bg-gradient-to-r from-brand-accent to-brand-accentViolet bg-clip-text text-transparent">PromptQL</span>
                    </h2>
                    <p className="text-xs text-brand-textMuted text-center mt-1.5 mb-6 font-semibold">
                      {isLoginMode 
                        ? 'Enter your credentials to access your workspace' 
                        : 'Sign up to start querying databases in plain English'
                      }
                    </p>
                  </>
                )}
              </div>

              <CardContent className="p-0">
                {authSuccess ? (
                  <div className="py-10 flex flex-col items-center justify-center text-center space-y-3 animate-slideFade">
                    <div className="h-12 w-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-500 dark:text-emerald-400">
                      <Sparkles className="h-6 w-6 animate-pulse" />
                    </div>
                    <h4 className="text-base font-bold text-brand-text">
                      {isLoginMode ? 'Authenticated Successfully!' : 'Account Created Successfully!'}
                    </h4>
                    <p className="text-xs text-brand-textMuted flex items-center gap-1.5 justify-center font-medium">
                      Redirecting to Workspace Dashboard <ArrowRight className="h-3.5 w-3.5 animate-bounce" />
                    </p>
                  </div>
                ) : authStep === 'otp' ? (
                  <form onSubmit={handleVerifyOtp} className="space-y-6 animate-slideFade flex flex-col items-center">
                    <OTPInput 
                      value={otpCode}
                      onChange={(val) => {
                        setOtpCode(val);
                        if (otpError) setOtpError('');
                      }}
                      disabled={isVerifying}
                    />
                    
                    {otpError && (
                      <p className="text-sm text-red-500 font-bold text-center mt-2 animate-shake">
                        {otpError}
                      </p>
                    )}

                    <div className="w-full flex flex-col gap-3 pt-2">
                      <Button 
                        type="submit" 
                        variant="primary" 
                        className="w-full min-h-[44px] rounded-full" 
                        isLoading={isVerifying}
                        disabled={otpCode.length !== 6 || isVerifying}
                      >
                        Verify
                      </Button>

                      <div className="flex items-center justify-between text-xs font-semibold px-1">
                        <button
                          type="button"
                          onClick={() => { setAuthStep('form'); setOtpCode(''); setOtpError(''); }}
                          className="text-brand-textMuted hover:text-brand-text transition-colors focus:outline-none"
                        >
                          &larr; Back
                        </button>
                        
                        <button
                          type="button"
                          onClick={handleResend}
                          disabled={resendCooldown > 0}
                          className={`focus:outline-none ${resendCooldown > 0 ? "text-brand-textMuted/50 cursor-not-allowed" : "text-brand-accent hover:underline"}`}
                        >
                          {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend code"}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form 
                    key={isLoginMode ? 'login-form' : 'signup-form'}
                    onSubmit={handleSubmit} 
                    className="space-y-4 animate-slideFade"
                  >
                    {/* Name field (Only in Signup mode) */}
                    {!isLoginMode && (
                      <div className="animate-slideFade">
                        <Input
                          label="Full Name"
                          placeholder="John Doe"
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (errors.name) setErrors(prev => ({ ...prev, name: undefined }));
                          }}
                          error={errors.name}
                          className="rounded-full min-h-[44px]"
                          leftIcon={<User className="h-4.5 w-4.5" />}
                        />
                      </div>
                    )}

                    {/* Email field */}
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

                    {/* Password field */}
                    <Input
                      label="Password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
                      }}
                      error={errors.password}
                      className="rounded-full min-h-[44px]"
                      leftIcon={<Lock className="h-4.5 w-4.5" />}
                      rightIcon={
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="p-1.5 text-brand-textMuted dark:text-brand-textMuted/75 hover:text-brand-text transition-colors cursor-pointer focus:outline-none"
                        >
                          {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                        </button>
                      }
                    />

                    {/* Terms Agreement Checkbox (Only in Signup mode) */}
                    {!isLoginMode && (
                      <div className="flex flex-col gap-1 pt-1 animate-slideFade">
                        <div className="flex items-start gap-2.5">
                          <input
                            id="agreeTerms"
                            type="checkbox"
                            checked={agreeTerms}
                            onChange={(e) => {
                              setAgreeTerms(e.target.checked);
                              if (errors.terms) setErrors(prev => ({ ...prev, terms: undefined }));
                            }}
                            className="mt-1 h-4 w-4 rounded border-brand-border bg-brand-input text-brand-accent focus:ring-brand-accent/50 focus:ring-2 cursor-pointer shrink-0"
                          />
                          <label htmlFor="agreeTerms" className="text-xs text-brand-textMuted leading-relaxed cursor-pointer select-none font-medium">
                            I agree to the{' '}
                            <a href="#" className="text-brand-accent hover:underline font-semibold">Terms of Service</a>
                            {' '}and{' '}
                            <a href="#" className="text-brand-accent hover:underline font-semibold">Privacy Policy</a>.
                          </label>
                        </div>
                        {errors.terms && (
                          <p className="text-[11px] text-red-500 dark:text-red-400 font-semibold mt-1 pl-6">
                            {errors.terms}
                          </p>
                        )}
                      </div>
                    )}

                    {isLoginMode && (
                      <div className="flex items-center justify-end select-none">
                        <a href="#" className="text-xs font-semibold text-brand-accent hover:underline">
                          Forgot password?
                        </a>
                      </div>
                    )}

                    {/* Submit Button */}
                    <Button type="submit" variant="primary" className="w-full mt-2 min-h-[44px] rounded-full" isLoading={isLoading}>
                      {isLoginMode ? 'Sign In' : 'Sign Up'}
                    </Button>
                  </form>
                )}

                {/* Continue with OAuth Divider */}
                {!authSuccess && authStep === 'form' && (
                  <>
                    <div className="relative my-6 w-full select-none">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-brand-border" />
                      </div>
                      <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-wider">
                        <span className="bg-brand-card px-3 text-brand-textMuted">
                          Or continue with
                        </span>
                      </div>
                    </div>

                    {/* Google and Github OAuth Pill Buttons */}
                    <div className="grid grid-cols-2 gap-4">
                      <button
                        type="button"
                        className="flex items-center justify-center gap-2 rounded-full border border-brand-border bg-brand-input px-4 py-2.5 text-xs font-semibold hover:bg-brand-card hover:border-brand-border/80 transition-all select-none cursor-pointer min-h-[44px] text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/20"
                      >
                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                          <path fill="#EA4335" d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.13-5.136 4.13A5.85 5.85 0 0 1 8.1 12.7c0-3.21 2.61-5.83 5.89-5.83 1.54 0 2.94.58 4 1.54l3.05-3.05a9.88 9.88 0 0 0-7.05-2.83C8.44 2.53 4 6.96 4 12.37s4.44 9.84 9.94 9.84c5.73 0 9.87-4.03 9.87-9.84 0-.67-.06-1.32-.17-2.085H12.24Z"/>
                        </svg>
                        Google
                      </button>
                      <button
                        type="button"
                        className="flex items-center justify-center gap-2 rounded-full border border-brand-border bg-brand-input px-4 py-2.5 text-xs font-semibold hover:bg-brand-card hover:border-brand-border/80 transition-all select-none cursor-pointer min-h-[44px] text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/20"
                      >
                        <svg className="h-4 w-4 shrink-0 fill-current text-brand-text" viewBox="0 0 24 24">
                          <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.167 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.646.64.699 1.026 1.592 1.026 2.683 0 3.842-2.337 4.687-4.565 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.164 22 16.418 22 12c0-5.523-4.477-10-10-10z"/>
                        </svg>
                        GitHub
                      </button>
                    </div>
                  </>
                )}
              </CardContent>

              {/* Mode Toggle Footer */}
              <CardFooter className="flex flex-col space-y-4 pb-0 pt-6 border-0 items-center justify-center">
                <div className="text-center text-xs text-brand-textMuted select-none font-medium">
                  {isLoginMode ? "Don't have an account?" : "Already have an account?"}{' '}
                  <button
                    type="button"
                    onClick={toggleMode}
                    className="font-bold text-brand-accent hover:underline focus:outline-none cursor-pointer"
                  >
                    {isLoginMode ? 'Sign up' : 'Sign in'}
                  </button>
                </div>

                {/* Sub-Footer Terms Links */}
                <div className="flex items-center justify-center gap-4 text-[10px] text-brand-textMuted/60 font-semibold select-none pt-2 border-t border-brand-borderMuted w-full">
                  <a href="#" className="hover:text-brand-text transition-colors">Terms of Service</a>
                  <span className="text-brand-borderMuted">&bull;</span>
                  <a href="#" className="hover:text-brand-text transition-colors">Privacy Policy</a>
                </div>
              </CardFooter>
            </Card>
          </div>

        </div>
      </div>
    </div>
  );
}
