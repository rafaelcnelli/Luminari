import { useEffect, useState } from 'react';
import { Download, MonitorDown, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'drawer';
  onAction?: () => void;
}

export function PWAInstallButton({
  variant = 'compact',
  onAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  // Automatically suppress install UI when already running as an installed PWA
  if (isInstalled) {
    return null;
  }

  // In the compact header bar, only render when native prompt is ready or on iOS Safari
  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onAction?.();
      return;
    }
    setShowGuide(true);
  };

  const guideModal = showGuide ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instalar LuminaStage localmente"
      data-testid="pwa-install-guide-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => setShowGuide(false)}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-xl border border-[#262E40] bg-[#11151E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#222938] bg-[#0D1017] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="Ícone do LuminaStage"
              className="h-9 w-9 rounded-lg border border-blue-500/30 shadow-md"
              referrerPolicy="no-referrer"
            />
            <div>
              <h3 className="text-sm font-semibold text-white">Instalar LuminaStage</h3>
              <p className="text-[11px] text-[#8E9BB0]">Aplicativo local (PWA) com suporte offline</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Fechar instruções de instalação"
            className="rounded-md p-1.5 text-[#94A3B8] hover:bg-[#1B2232] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-xs leading-relaxed text-[#CBD5E1]">
          {isIOS ? (
            <>
              <p className="text-[#94A3B8]">
                No Safari do iPhone ou iPad, siga estes passos para instalar o LuminaStage na Tela
                de Início:
              </p>
              <ol className="space-y-2 rounded-lg border border-[#222938] bg-[#0B0E14] p-3">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-[11px] font-bold text-blue-400">
                    1
                  </span>
                  <span>
                    Toque no botão <strong className="text-white">Compartilhar</strong>{' '}
                    <Share className="inline h-3.5 w-3.5 text-blue-400" /> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-[11px] font-bold text-blue-400">
                    2
                  </span>
                  <span>
                    Role para baixo e toque em{' '}
                    <strong className="text-white">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-[11px] font-bold text-blue-400">
                    3
                  </span>
                  <span>
                    Toque em <strong className="text-white">Adicionar</strong> para abrir como
                    aplicativo independente.
                  </span>
                </li>
              </ol>
            </>
          ) : (
            <>
              <p className="text-[#94A3B8]">
                Para instalar o LuminaStage no computador ou Android com ícone próprio e modo
                offline:
              </p>
              <ol className="space-y-2 rounded-lg border border-[#222938] bg-[#0B0E14] p-3">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-[11px] font-bold text-blue-400">
                    1
                  </span>
                  <span>
                    Abra o app em uma aba direta do <strong className="text-white">Chrome</strong>{' '}
                    ou <strong className="text-white">Edge</strong> (fora de pré-visualizações
                    embutidas).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-[11px] font-bold text-blue-400">
                    2
                  </span>
                  <span>
                    Clique no ícone <strong className="text-white">Instalar</strong>{' '}
                    <MonitorDown className="inline h-3.5 w-3.5 text-blue-400" /> na barra de
                    endereço (ou menu ⋮ → <strong className="text-white">Instalar aplicativo</strong>
                    ).
                  </span>
                </li>
              </ol>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="w-full rounded-lg bg-[#1C2333] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#252F44]"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (variant === 'drawer') {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-install-drawer-btn"
          onClick={() => void handleClick()}
          className="flex w-full items-center gap-2.5 rounded-lg border border-blue-500/35 bg-blue-600/12 px-3 py-2 text-left text-xs font-semibold text-blue-100 transition-colors hover:bg-blue-600/22"
        >
          <img
            src="/pwa-192x192.png"
            alt=""
            aria-hidden="true"
            className="h-6 w-6 shrink-0 rounded-md border border-blue-400/30"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0 flex-1">
            <span className="block truncate">
              {isInstallable
                ? 'Instalar App no Dispositivo'
                : isIOS
                  ? 'Instalar no iPhone / iPad'
                  : 'Instalar App Local (PWA)'}
            </span>
            <span className="block text-[10px] font-normal text-blue-200/75">
              Atalho nativo e uso offline
            </span>
          </div>
          <Download className="h-3.5 w-3.5 shrink-0 text-blue-300" />
        </button>
        {guideModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleClick()}
        title={
          isIOS
            ? 'Instalar LuminaStage na Tela de Início do iPhone/iPad'
            : 'Instalar LuminaStage localmente como aplicativo'
        }
        className="hidden sm:flex items-center gap-1.5 rounded-md border border-blue-500/40 bg-blue-600/15 px-2.5 py-1.5 text-xs font-semibold text-blue-100 transition-colors hover:border-blue-400/60 hover:bg-blue-600/25 whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-blue-300" />
        <span className="hidden lg:inline">{isIOS ? 'Instalar iOS' : 'Instalar'}</span>
      </button>
      {guideModal}
    </>
  );
}
