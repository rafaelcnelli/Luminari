import {
  ArrowLeftRight,
  ExternalLink,
  Maximize2,
  Monitor,
  MonitorCheck,
  MonitorOff,
  Play,
  RefreshCw,
  ScanEye,
} from 'lucide-react';
import {
  computeMonitorMapLayout,
  type DisplayScreenInfo,
  type ScreenDetectionStatus,
} from '../utils/displayManager';

interface DisplayPickerPopoverProps {
  screens: DisplayScreenInfo[];
  targetScreenId: string | null;
  detectionStatus: ScreenDetectionStatus;
  isExtendedHint: boolean;
  windowManagementSupported: boolean;
  secondScreenConnected: boolean;
  onDetectScreens: () => void;
  onSelectTargetScreen: (screenId: string) => void;
  onSwapScreens: () => void;
  onIdentifyProjection: () => void;
  onOpenProjectionOnTarget: () => void;
  onCloseProjection: () => void;
  onStartPresenterMode: () => void;
  onEnterLocalFullscreen: () => void;
  onClosePopover: () => void;
}

export function DisplayPickerPopover({
  screens,
  targetScreenId,
  detectionStatus,
  isExtendedHint,
  windowManagementSupported,
  secondScreenConnected,
  onDetectScreens,
  onSelectTargetScreen,
  onSwapScreens,
  onIdentifyProjection,
  onOpenProjectionOnTarget,
  onCloseProjection,
  onStartPresenterMode,
  onEnterLocalFullscreen,
  onClosePopover,
}: DisplayPickerPopoverProps) {
  const monitorBoxes = computeMonitorMapLayout(screens);
  const hasMultipleScreens = screens.length > 1;

  return (
    <div
      role="dialog"
      aria-label="Configuração de telas do PC e projeção"
      data-testid="display-picker-popover"
      className="absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-1rem)] sm:w-[376px] rounded-xl border border-[#2C3548] bg-[#121620] p-3.5 shadow-2xl space-y-3"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Monitor className="h-4 w-4 text-blue-400" />
          <span className="text-xs font-semibold text-white">Telas do PC e Projeção</span>
        </div>
        <button
          type="button"
          onClick={onDetectScreens}
          className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-blue-500/70 hover:text-white"
        >
          <RefreshCw className="h-3 w-3" />
          <span>Detectar Telas</span>
        </button>
      </div>

      {/* Visual Multi-Monitor Arrangement Diagram */}
      <div className="rounded-lg border border-[#232936] bg-[#0A0D13] p-2.5">
        <div className="relative mx-auto h-24 w-full max-w-[300px]">
          {monitorBoxes.map(({ screen, xPct, yPct, wPct, hPct }) => {
            const isTarget = screen.id === targetScreenId;
            return (
              <button
                key={screen.id}
                type="button"
                onClick={() => onSelectTargetScreen(screen.id)}
                title={`${screen.label} (${screen.resolution}) — Clique para projetar nesta tela`}
                className={`absolute flex flex-col items-center justify-center rounded-md border p-1 transition-all ${
                  isTarget
                    ? 'z-10 border-blue-400 bg-blue-600/25 text-white ring-1 ring-blue-400/60'
                    : 'border-[#313B50] bg-[#151A26] text-[#94A3B8] hover:border-[#4B5A78] hover:text-white'
                }`}
                style={{
                  left: `calc(${xPct}% + 2px)`,
                  top: `calc(${yPct}% + 2px)`,
                  width: `calc(${wPct}% - 4px)`,
                  height: `calc(${hPct}% - 4px)`,
                }}
              >
                <span className="font-mono-tabular text-sm font-bold leading-none">
                  {screen.index + 1}
                </span>
                <span className="mt-1 truncate max-w-full text-[9px] font-medium opacity-90">
                  {isTarget ? 'PROJEÇÃO' : screen.isCurrent ? 'OPERADOR' : 'DISPONÍVEL'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Screen List */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#8E9BB0]">
            Tela de destino do telão ({screens.length} {screens.length === 1 ? 'detectada' : 'detectadas'})
          </span>
          {hasMultipleScreens && (
            <button
              type="button"
              onClick={onSwapScreens}
              className="flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300"
            >
              <ArrowLeftRight className="h-3 w-3" />
              <span>Trocar tela</span>
            </button>
          )}
        </div>

        <div className="max-h-36 space-y-1 overflow-y-auto">
          {screens.map((screen) => {
            const isTarget = screen.id === targetScreenId;
            return (
              <button
                key={screen.id}
                type="button"
                aria-pressed={isTarget}
                onClick={() => onSelectTargetScreen(screen.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  isTarget
                    ? 'border-blue-500/80 bg-blue-600/15 text-white'
                    : 'border-[#232936] bg-[#0D1017] text-[#CBD5E1] hover:border-[#364159]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {isTarget ? (
                    <MonitorCheck className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                  ) : (
                    <Monitor className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{screen.label}</p>
                    <p className="font-mono-tabular text-[10px] text-[#7C889F]">
                      {screen.resolution}
                      {screen.isCurrent ? ' · Tela atual' : ' · Monitor externo'}
                    </p>
                  </div>
                </div>
                {isTarget && (
                  <span className="shrink-0 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                    Telão
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contextual Multi-Screen Guidance */}
      {!hasMultipleScreens && (
        <div className="rounded-md border border-[#232936] bg-[#0D1017] px-2.5 py-2 text-[11px] leading-relaxed text-[#94A3B8]">
          {detectionStatus === 'denied' ? (
            <span>
              Permissão de múltiplas telas negada no navegador. Você ainda pode abrir a projeção e arrastá-la para o segundo monitor (duplo clique para tela cheia).
            </span>
          ) : !windowManagementSupported ? (
            <span>
              Para detecção automática de monitores, use Chrome ou Edge no PC. Você também pode abrir a janela de projeção e movê-la para o telão.
            </span>
          ) : isExtendedHint ? (
            <span>
              Segunda tela detectada no sistema! Clique em <strong className="text-white">Detectar Telas</strong> acima para autorizar o envio direto ao telão.
            </span>
          ) : (
            <span>
              Conecte o datashow/TV no PC em modo <strong className="text-white">Estender (Win + P)</strong> e clique em <strong className="text-white">Detectar Telas</strong>.
            </span>
          )}
        </div>
      )}

      {/* Primary Presentation Launch Actions (PowerPoint Workflow) */}
      <div className="space-y-1.5 border-t border-[#232936] pt-2.5">
        <button
          type="button"
          onClick={() => {
            onClosePopover();
            onStartPresenterMode();
          }}
          className="flex w-full items-center justify-between rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
        >
          <span className="flex items-center gap-2">
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Iniciar Modo Apresentador</span>
          </span>
          <span className="font-mono-tabular text-[11px] text-blue-100">F5</span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          {secondScreenConnected ? (
            <>
              <button
                type="button"
                onClick={onIdentifyProjection}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-blue-500/60 hover:text-white"
              >
                <ScanEye className="h-3.5 w-3.5 text-blue-400" />
                <span>Identificar Tela</span>
              </button>
              <button
                type="button"
                onClick={onCloseProjection}
                className="flex items-center justify-center gap-1.5 rounded-md border border-red-500/35 bg-red-950/30 px-2.5 py-1.5 text-[11px] font-medium text-red-200 transition-colors hover:bg-red-950/60"
              >
                <MonitorOff className="h-3.5 w-3.5" />
                <span>Fechar Telão</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onClosePopover();
                  onOpenProjectionOnTarget();
                }}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-blue-500/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir Telão</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClosePopover();
                  onEnterLocalFullscreen();
                }}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-blue-500/60 hover:text-white"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Tela Cheia Aqui</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
