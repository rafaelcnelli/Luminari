import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  Download,
  Eraser,
  ExternalLink,
  FileJson,
  FileText,
  ListMusic,
  Maximize2,
  Menu,
  Monitor,
  MonitorOff,
  Play,
  RefreshCw,
  ScanEye,
  Smartphone,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { DisplayScreenInfo, ScreenDetectionStatus } from '../utils/displayManager';
import { DisplayPickerPopover } from './DisplayPickerPopover';
import { PWAInstallButton } from './PWAInstallButton';

export type WorkspaceMode = 'songs' | 'bible';

interface TopToolbarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
  isBlackout: boolean;
  isCleared: boolean;
  onToggleBlackout: () => void;
  onToggleClear: () => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onExportTxt: () => void;
  onImportTxtFile: (file: File) => void;
  onEnterFullscreen: () => void;
  onOpenSecondScreen: () => void;
  onCloseSecondScreen: () => void;
  onStartPresenterMode: () => void;
  screens: DisplayScreenInfo[];
  targetScreenId: string | null;
  detectionStatus: ScreenDetectionStatus;
  isExtendedHint: boolean;
  windowManagementSupported: boolean;
  onDetectScreens: () => void;
  onSelectTargetScreen: (screenId: string) => void;
  onSwapScreens: () => void;
  onIdentifyProjection: () => void;
  hasActiveSong: boolean;
  secondScreenConnected: boolean;
  workspaceMode: WorkspaceMode;
  isBibleLive: boolean;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  remoteSessionId: string | null;
  remoteMemberCount: number;
  onOpenRemoteControl: () => void;
}

export function TopToolbar({
  projectName,
  onProjectNameChange,
  isBlackout,
  isCleared,
  onToggleBlackout,
  onToggleClear,
  onExportJson,
  onImportJsonFile,
  onExportTxt,
  onImportTxtFile,
  onEnterFullscreen,
  onOpenSecondScreen,
  onCloseSecondScreen,
  onStartPresenterMode,
  screens,
  targetScreenId,
  detectionStatus,
  isExtendedHint,
  windowManagementSupported,
  onDetectScreens,
  onSelectTargetScreen,
  onSwapScreens,
  onIdentifyProjection,
  hasActiveSong,
  secondScreenConnected,
  workspaceMode,
  isBibleLive,
  onWorkspaceModeChange,
  remoteSessionId,
  remoteMemberCount,
  onOpenRemoteControl,
}: TopToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'json' | 'txt' | 'displays' | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const txtInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [drawerOpen]);

  return (
    <>
      <header className="flex h-12 md:h-14 shrink-0 items-center justify-between gap-1.5 sm:gap-2 border-b border-[#232936] bg-[#11141B] px-2 sm:px-3.5 md:px-4">
        {/* Left: Hamburger Menu (< xl) + Brand + Project Name (xl+) + Mode Switcher (md+) */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
          {/* Hamburger Menu Button for Mobile & Tablet (< xl) */}
          <button
            type="button"
            data-testid="mobile-menu-btn"
            onClick={() => {
              setOpenMenu(null);
              setDrawerOpen(true);
            }}
            aria-label="Abrir menu principal"
            aria-expanded={drawerOpen}
            className="flex xl:hidden h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#262D3D] bg-[#161A23] text-[#CBD5E1] transition-colors hover:border-[#3A4660] hover:text-white"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <img
              src="/pwa-192x192.png"
              alt="LuminaStage"
              className="h-5 w-5 sm:h-6 sm:w-6 rounded-md border border-blue-500/30 shadow-sm shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="text-[13px] sm:text-[15px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              LuminaStage
            </span>
          </div>

          <span aria-hidden="true" className="hidden xl:inline text-[#3A4356] select-none shrink-0">
            /
          </span>
          <label htmlFor="project-name-input" className="sr-only">
            Nome do projeto ou culto
          </label>
          <input
            id="project-name-input"
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange(e.target.value)}
            placeholder="Nome do culto ou evento"
            className="hidden xl:block w-full max-w-[190px] truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-[#E2E8F0] transition-colors hover:border-[#2A3244] hover:bg-[#171B24] focus:border-blue-500/70 focus:bg-[#171B24] focus:outline-none"
          />

          {/* Primary Workspace Mode Switcher: Músicas | Bíblia (md+; on mobile it lives in bottom nav + hamburger) */}
          <div
            role="tablist"
            aria-label="Alternar entre Músicas e Bíblia"
            className="hidden md:flex ml-1 items-center gap-0.5 rounded-lg border border-[#252C3B] bg-[#0B0E14] p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              data-testid="top-tab-songs"
              aria-selected={workspaceMode === 'songs'}
              onClick={() => onWorkspaceModeChange('songs')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                workspaceMode === 'songs'
                  ? 'bg-[#222A3B] text-white'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" />
              <span>Músicas</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="top-tab-bible"
              aria-selected={workspaceMode === 'bible'}
              onClick={() => onWorkspaceModeChange('bible')}
              title="Abrir Bíblia Integrada para projeção ao vivo (atalho Ctrl+B)"
              className={`relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                workspaceMode === 'bible'
                  ? 'bg-blue-600 text-white'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Bíblia</span>
              {isBibleLive && (
                <span
                  aria-label="Bíblia no ar"
                  className="h-2 w-2 rounded-full bg-red-500 ring-2 ring-red-500/40"
                />
              )}
            </button>
          </div>
        </div>

        {/* Right: File menus (xl+), Live output controls, Displays (sm+), Presentation launch */}
        <div ref={menuContainerRef} className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
          {/* Desktop File Import / Export menus (xl+ — available in hamburger drawer on < xl) */}
          <div className="hidden xl:flex items-center gap-1.5">
            {/* JSON Presentation menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'json' ? null : 'json'))}
                aria-expanded={openMenu === 'json'}
                aria-haspopup="menu"
                className="flex items-center gap-1.5 rounded-md border border-[#262D3D] bg-[#161A23] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#364057] hover:text-white whitespace-nowrap shrink-0"
              >
                <FileJson className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Projeto .json</span>
                <ChevronDown className="h-3 w-3 text-[#64748B]" />
              </button>
              {openMenu === 'json' && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-lg border border-[#2A3244] bg-[#141821] p-1 shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      jsonInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E2432]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Importar Apresentação (.json)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      onExportJson();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E2432]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Exportar Apresentação (.json)</span>
                  </button>
                </div>
              )}
            </div>

            {/* TXT Lyrics menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'txt' ? null : 'txt'))}
                aria-expanded={openMenu === 'txt'}
                aria-haspopup="menu"
                className="flex items-center gap-1.5 rounded-md border border-[#262D3D] bg-[#161A23] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#364057] hover:text-white whitespace-nowrap shrink-0"
              >
                <FileText className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Letra .txt</span>
                <ChevronDown className="h-3 w-3 text-[#64748B]" />
              </button>
              {openMenu === 'txt' && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1.5 w-52 rounded-lg border border-[#2A3244] bg-[#141821] p-1 shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      txtInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E2432]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Importar Letra (.txt)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!hasActiveSong}
                    onClick={() => {
                      setOpenMenu(null);
                      onExportTxt();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E2432] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Exportar Letra (.txt)</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div aria-hidden="true" className="hidden xl:block h-5 w-px bg-[#232936] mx-0.5" />

          {/* Live Output Overrides: Blackout (B) & Clear (C) */}
          <button
            type="button"
            onClick={onToggleBlackout}
            aria-pressed={isBlackout}
            aria-label="Blackout (atalho B)"
            title="Atalho: B — Tela preta (oculta texto e fundo)"
            className={`flex items-center gap-1 rounded-md border px-1.5 sm:px-2 md:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isBlackout
                ? 'border-red-500/80 bg-red-600 text-white'
                : 'border-[#262D3D] bg-[#161A23] text-[#CBD5E1] hover:border-[#364057] hover:text-white'
            }`}
          >
            <MonitorOff className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Blackout</span>
            <span className="hidden sm:inline font-mono-tabular text-[10px] sm:text-[11px] opacity-75">B</span>
          </button>

          <button
            type="button"
            onClick={onToggleClear}
            aria-pressed={isCleared}
            aria-label="Limpar texto (atalho C)"
            title="Atalho: C — Limpar texto (mantém o fundo)"
            className={`flex items-center gap-1 rounded-md border px-1.5 sm:px-2 md:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isCleared
                ? 'border-amber-500/80 bg-amber-600 text-white'
                : 'border-[#262D3D] bg-[#161A23] text-[#CBD5E1] hover:border-[#364057] hover:text-white'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Limpar</span>
            <span className="hidden sm:inline font-mono-tabular text-[10px] sm:text-[11px] opacity-75">C</span>
          </button>

          <div aria-hidden="true" className="hidden sm:block h-5 w-px bg-[#232936] mx-0.5" />

          {/* Remote Control (PC <-> Phone) Pairing Button */}
          <button
            type="button"
            data-testid="remote-control-btn"
            onClick={() => {
              setOpenMenu(null);
              onOpenRemoteControl();
            }}
            aria-label={
              remoteSessionId
                ? `Controle Remoto ativo na sala ${remoteSessionId}`
                : 'Abrir Controle Remoto pelo Celular'
            }
            title={
              remoteSessionId
                ? `Controle Remoto conectado · Sala ${remoteSessionId} (${remoteMemberCount} aparelhos)`
                : 'Controlar o telão do PC pelo celular (QR Code / Código)'
            }
            className={`flex items-center gap-1.5 rounded-md border px-1.5 sm:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              remoteSessionId
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'border-[#262D3D] bg-[#161A23] text-[#CBD5E1] hover:border-blue-500/60 hover:text-white'
            }`}
          >
            <Wifi
              className={`h-3.5 w-3.5 ${
                remoteSessionId ? 'text-emerald-400' : 'text-blue-400'
              }`}
            />
            {remoteSessionId ? (
              <span className="hidden md:inline font-mono-tabular text-[11px] font-bold tracking-wider">
                {remoteSessionId}
              </span>
            ) : (
              <span className="hidden lg:inline">Remoto</span>
            )}
          </button>

          {/* In-App PWA Install Button (hidden automatically when already installed) */}
          <PWAInstallButton variant="compact" />

          {/* PC Multi-Screen Display Manager Popover (sm+; on phones inside Hamburger Drawer) */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              data-testid="displays-menu-btn"
              onClick={() => setOpenMenu((m) => (m === 'displays' ? null : 'displays'))}
              aria-expanded={openMenu === 'displays'}
              aria-haspopup="dialog"
              title="Configurar telas do PC, datashow e projeção"
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                secondScreenConnected
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-[#2C3548] bg-[#1A202E] text-[#F1F5F9] hover:border-[#3F4C67] hover:bg-[#222A3C]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {secondScreenConnected
                  ? 'Telão Ativo'
                  : screens.length > 1
                    ? `Telas (${screens.length})`
                    : 'Telas'}
              </span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {openMenu === 'displays' && (
              <DisplayPickerPopover
                screens={screens}
                targetScreenId={targetScreenId}
                detectionStatus={detectionStatus}
                isExtendedHint={isExtendedHint}
                windowManagementSupported={windowManagementSupported}
                secondScreenConnected={secondScreenConnected}
                onDetectScreens={onDetectScreens}
                onSelectTargetScreen={onSelectTargetScreen}
                onSwapScreens={onSwapScreens}
                onIdentifyProjection={onIdentifyProjection}
                onOpenProjectionOnTarget={onOpenSecondScreen}
                onCloseProjection={onCloseSecondScreen}
                onStartPresenterMode={onStartPresenterMode}
                onEnterLocalFullscreen={onEnterFullscreen}
                onClosePopover={() => setOpenMenu(null)}
              />
            )}
          </div>

          {/* Primary CTA: PowerPoint-style Presenter Mode (F5) */}
          <button
            type="button"
            data-testid="start-presenter-btn"
            onClick={onStartPresenterMode}
            title="Iniciar Modo Apresentador estilo PowerPoint (atalho F5)"
            className="flex items-center gap-1 sm:gap-1.5 rounded-md bg-blue-600 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Apresentar</span>
            <span className="hidden lg:inline font-mono-tabular text-[10px] text-blue-100">F5</span>
          </button>
        </div>

        {/* Hidden file inputs for JSON and TXT import */}
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Selecionar arquivo JSON da apresentação"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportJsonFile(file);
            e.target.value = '';
          }}
        />
        <input
          ref={txtInputRef}
          type="file"
          accept=".txt,text/plain"
          className="hidden"
          aria-label="Selecionar arquivo TXT de letra"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportTxtFile(file);
            e.target.value = '';
          }}
        />
      </header>

      {/* Responsive Hamburger Navigation & Tools Drawer (< xl) */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação e ferramentas"
          data-testid="mobile-nav-drawer"
          className="fixed inset-0 z-50 flex xl:hidden"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />

          {/* Slide-over Panel */}
          <div className="relative z-10 flex h-full w-[296px] max-w-[86vw] flex-col border-r border-[#262E3F] bg-[#10141D] shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#232936] px-4 py-3">
              <div className="flex items-center gap-2">
                <img
                  src="/pwa-192x192.png"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 rounded-md border border-blue-500/30"
                  referrerPolicy="no-referrer"
                />
                <span className="text-sm font-bold tracking-tight text-white">LuminaStage</span>
                {secondScreenConnected && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Telão Ativo
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar menu"
                className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-[#1C2333] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Drawer Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Project / Service Name */}
              <div>
                <label
                  htmlFor="drawer-project-name"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#7C889F]"
                >
                  Nome do Culto / Evento
                </label>
                <input
                  id="drawer-project-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => onProjectNameChange(e.target.value)}
                  placeholder="Nome do culto ou evento"
                  className="w-full rounded-md border border-[#283144] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Workspace Switcher */}
              <div>
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#7C889F]">
                  Modo de Operação
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onWorkspaceModeChange('songs');
                      setDrawerOpen(false);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      workspaceMode === 'songs'
                        ? 'border-blue-500/60 bg-blue-600/20 text-white'
                        : 'border-[#252D3E] bg-[#141925] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <ListMusic className="h-3.5 w-3.5" />
                    <span>Músicas</span>
                  </button>
                  <button
                    type="button"
                    data-testid="drawer-tab-bible"
                    onClick={() => {
                      onWorkspaceModeChange('bible');
                      setDrawerOpen(false);
                    }}
                    className={`relative flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      workspaceMode === 'bible'
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'border-[#252D3E] bg-[#141925] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Bíblia</span>
                    {isBibleLive && (
                      <span className="h-2 w-2 rounded-full bg-red-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Projection & Screens */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#7C889F]">
                  Projeção, Telas e Celular
                </span>
                <button
                  type="button"
                  data-testid="drawer-remote-control-btn"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenRemoteControl();
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    remoteSessionId
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                      : 'border-blue-500/40 bg-blue-600/15 text-blue-100 hover:bg-blue-600/25'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>
                      {remoteSessionId
                        ? `Remoto · Sala ${remoteSessionId}`
                        : 'Controle Remoto (PC ↔ Celular)'}
                    </span>
                  </span>
                  {remoteSessionId && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onStartPresenterMode();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Modo Apresentador (F5)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onEnterFullscreen();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-[#262E3F] bg-[#141925] px-3 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1C2333]"
                >
                  <Maximize2 className="h-3.5 w-3.5 text-[#94A3B8]" />
                  <span>Tela Cheia Aqui</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    if (secondScreenConnected) {
                      onCloseSecondScreen();
                    } else {
                      onOpenSecondScreen();
                    }
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-[#262E3F] bg-[#141925] px-3 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1C2333]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    {secondScreenConnected ? 'Encerrar Segunda Tela (Telão)' : 'Abrir Segunda Tela / Telão'}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDetectScreens();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#262E3F] bg-[#141925] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Detectar Telas</span>
                  </button>
                  {screens.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => onSwapScreens()}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-[#262E3F] bg-[#141925] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] hover:text-white"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      <span>Trocar Telas</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!secondScreenConnected}
                      onClick={() => {
                        setDrawerOpen(false);
                        onIdentifyProjection();
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-[#262E3F] bg-[#141925] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] hover:text-white disabled:opacity-40"
                    >
                      <ScanEye className="h-3 w-3" />
                      <span>Identificar</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Project & Lyrics Files */}
              <div className="space-y-1.5 border-t border-[#232936] pt-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#7C889F]">
                  Arquivos do Projeto
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    jsonInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1B2232]"
                >
                  <Upload className="h-3.5 w-3.5 text-[#94A3B8]" />
                  <span>Importar Apresentação (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onExportJson();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1B2232]"
                >
                  <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                  <span>Exportar Apresentação (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    txtInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1B2232]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#94A3B8]" />
                  <span>Importar Letra (.txt)</span>
                </button>
                <button
                  type="button"
                  disabled={!hasActiveSong}
                  onClick={() => {
                    setDrawerOpen(false);
                    onExportTxt();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1B2232] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                  <span>Exportar Letra (.txt)</span>
                </button>
              </div>

              {/* Local PWA Installation */}
              <div className="space-y-1.5 border-t border-[#232936] pt-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#7C889F]">
                  Aplicativo Local
                </span>
                <PWAInstallButton
                  variant="drawer"
                  onAction={() => setDrawerOpen(false)}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
