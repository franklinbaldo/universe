import { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install Bayesian Universe Lab for offline local execution"
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 rounded transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Install App</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#111622] border border-[#1E293B] rounded shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-100 uppercase tracking-wider">
                Install on iOS / iPadOS
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close iOS install instructions"
                className="text-slate-400 hover:text-slate-100 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                Install <strong className="text-slate-100">Bayesian Universe Lab</strong> to run local simulations offline in standalone fullscreen mode:
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                <li className="flex items-start gap-1.5">
                  <span className="font-mono text-cyan-400">1.</span>
                  <span>
                    Tap the Safari <Share className="inline w-3.5 h-3.5 text-cyan-400 mx-0.5" /> Share button in the browser toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="font-mono text-cyan-400">2.</span>
                  <span>
                    Scroll down and select <strong className="text-slate-100">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="font-mono text-cyan-400">3.</span>
                  <span>
                    Tap <strong className="text-slate-100">Add</strong> to launch BayesLab locally with OPFS & IndexedDB storage.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-1.5 text-xs font-medium bg-[#182032] hover:bg-[#222D45] border border-[#283548] text-slate-100 rounded transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="shrink-0 bg-[#18140C] border-b border-amber-500/40 px-3 py-1 flex items-center justify-center gap-2 text-[11px] font-mono text-amber-300"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Local Mode — Simulation kernel, WASM engines, and OPFS/IndexedDB persistence remain fully operational.</span>
    </div>
  );
}
