import { CloudOff, Download, RefreshCw, Share, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'w-full min-h-[38px] px-3 inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#EA580C] dark:text-[#FB923C] bg-orange-500/12 hover:bg-orange-500/20 border border-orange-500/25 transition-colors'
            : 'min-h-[38px] px-3.5 inline-flex items-center gap-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 transition-all shadow-sm'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Install Spendy</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'w-full min-h-[38px] px-3 inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] glass-subpanel hover:bg-orange-500/10 transition-colors'
              : 'min-h-[38px] px-3.5 inline-flex items-center gap-2 rounded-xl text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] glass-subpanel hover:bg-orange-500/10 transition-colors'
          }
        >
          <Share className="w-3.5 h-3.5 shrink-0 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Spendy on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#120D0A]/65 backdrop-blur-sm p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm glass-panel rounded-3xl p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  aria-label="Close iOS install guide"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6B5E53] hover:bg-[#181310]/8 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="text-xs text-[#52473E] dark:text-[#D6CEC5] space-y-2 list-decimal pl-4">
                <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Open Spendy from your home screen for full-screen tracking.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({
  queuedCount = 0,
  syncing = false,
}: {
  queuedCount?: number;
  syncing?: boolean;
}) {
  const isOnline = useOnlineStatus();

  if (isOnline && queuedCount === 0 && !syncing) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-semibold shadow-lg border border-amber-500/35 bg-[#1E1712]/95 text-[#FAF8F5] backdrop-blur-md"
    >
      {!isOnline ? (
        <CloudOff className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      ) : (
        <RefreshCw
          className={`w-3.5 h-3.5 text-orange-400 shrink-0 ${syncing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
      )}
      <span>
        {!isOnline
          ? queuedCount > 0
            ? `Offline · ${queuedCount} queued to sync`
            : 'Offline mode · cached view'
          : syncing
            ? 'Syncing queued entries...'
            : `${queuedCount} queued entries ready`}
      </span>
    </div>
  );
}
