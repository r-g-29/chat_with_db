import type { Metadata } from 'next'
import './globals.css'
import { AuthProvider } from '@/lib/auth-context'

export const metadata: Metadata = {
  title: 'PromptQL - Chat with your Database, NO Query Required',
  description: 'Upload your database and chat with it in natural language. Connect SQL, NoSQL, or CSV/Excel files and query instantly and securely.',
  openGraph: {
    title: 'PromptQL - Chat with your Database',
    description: 'Query your data in plain English. NO Query Required.',
    type: 'website',
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        {/* Preconnecting and loading the premium Inter font */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
        
        {/* Blocking script to prevent theme flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('theme') || 'dark';
                  if (theme === 'dark') {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                } catch (e) {}
              })();
            `
          }}
        />
      </head>
      <body className="bg-brand-bg text-brand-text min-h-screen flex flex-col overflow-x-hidden relative">
        {/* Ambient formal background animation glow circles */}
        <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] bg-brand-accent/[0.04] dark:bg-brand-accent/[0.03] rounded-full blur-[120px] pointer-events-none z-0 animate-slowGlow" />
        <div className="absolute bottom-[20%] right-[-10%] w-[45vw] h-[45vw] bg-brand-accentViolet/[0.04] dark:bg-brand-accentViolet/[0.02] rounded-full blur-[120px] pointer-events-none z-0 animate-slowGlow" style={{ animationDelay: '-6s' }} />
        
        {/* Main layout container */}
        <div className="relative z-10 flex-1 flex flex-col">
          <AuthProvider>
            {children}
          </AuthProvider>
        </div>
      </body>
    </html>
  )
}
