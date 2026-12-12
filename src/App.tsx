import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { BuilderDashboard } from './dashboards/BuilderDashboard';
import { ContractorDashboard } from './dashboards/ContractorDashboard';
import { WorkerDashboard } from './dashboards/WorkerDashboard';
import { AgnesHoverProvider } from './components/agnes';
import { BB_EASE } from './components/ui/MotionPrimitives';

function AppRouter() {
  const { isAuthenticated, firebaseUser, account, authReady, loadingAccount, activeRole } =
    useAuth();

  if (!authReady || (firebaseUser && loadingAccount)) {
    return (
      <div className="min-h-screen bg-[#FAFAF9] dark:bg-[#07070B] text-[#171717] dark:text-zinc-100 flex items-center justify-center p-6 transition-colors duration-150">
        <div className="bg-white dark:bg-[#0D0E14] border border-[#E7E5E4] dark:border-white/[0.1] rounded-xl px-7 py-5 flex flex-col items-center gap-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-[0_16px_36px_rgba(0,0,0,0.6)]">
          <Loader2 className="w-5 h-5 animate-spin text-[#EA580C] dark:text-red-500" />
          <span className="text-sm font-semibold tracking-tight text-[#171717] dark:text-white">
            Brithak Bandhu
          </span>
          <span className="text-xs text-[#737373] dark:text-zinc-400">Loading workspace...</span>
        </div>
      </div>
    );
  }

  const viewKey = !isAuthenticated
    ? 'landing'
    : !account
      ? 'onboarding'
      : activeRole === 'builder'
        ? 'builder'
        : activeRole === 'contractor'
          ? 'contractor'
          : 'worker';

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={viewKey}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16, ease: BB_EASE }}
      >
        {viewKey === 'landing' ? (
          <LandingPage />
        ) : viewKey === 'onboarding' ? (
          <OnboardingPage />
        ) : viewKey === 'builder' ? (
          <BuilderDashboard />
        ) : viewKey === 'contractor' ? (
          <ContractorDashboard />
        ) : (
          <WorkerDashboard />
        )}
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <ThemeProvider>
          <AgnesHoverProvider>
            <AuthProvider>
              <AppRouter />
            </AuthProvider>
          </AgnesHoverProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
