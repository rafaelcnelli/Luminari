import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  Eraser,
  FileJson,
  FileText,
  Maximize2,
  Monitor,
  MonitorOff,
  Play,
  Upload,
} from 'lucide-react';
import type { DisplayScreenInfo, ScreenDetectionStatus } from '../utils/displayManager';
import { DisplayPickerPopover } from './DisplayPickerPopover';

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
}: TopToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'json' | 'txt' | 'mobile' | 'displays' | null>(null);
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

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-[#232936] bg-[#11141B] px-3 sm:px-4">
      {/* Left: Brand & Editable Project Name */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <span className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          LuminaStage
        </span>
        <span aria-hidden="true" className="hidden md:inline text-[#3A4356] select-none shrink-0">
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
          className="hidden md:block w-full max-w-[240px] truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-[#E2E8F0] transition-colors hover:border-[#2A3244] hover:bg-[#171B24] focus:border-blue-500/70 focus:bg-[#171B24] focus:outline-none"
        />
      </div>

      {/* Right: File menus, Live output controls, Presentation launch */}
      <div ref={menuContainerRef} className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Desktop File Import / Export menus */}
        <div className="hidden md:flex items-center gap-1.5">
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

        {/* Mobile/Tablet Compact Actions Menu (JSON, TXT, Project Name, Fullscreen) */}
        <div className="relative md:hidden">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'mobile' ? null : 'mobile'))}
            aria-expanded={openMenu === 'mobile'}
            aria-haspopup="menu"
            aria-label="Arquivos e opções do projeto"
            className="flex items-center gap-1 rounded-md border border-[#262D3D] bg-[#161A23] px-2 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white whitespace-nowrap shrink-0"
          >
            <FileJson className="h-3.5 w-3.5" />
            <ChevronDown className="h-3 w-3 text-[#64748B]" />
          </button>
          {openMenu === 'mobile' && (
            <div
              role="menu"
              className="absolute right-0 top-full z-40 mt-1.5 w-64 rounded-lg border border-[#2A3244] bg-[#141821] p-2 shadow-xl space-y-1"
            >
              <div className="px-2 pb-1.5 border-b border-[#232936]">
                <label htmlFor="mobile-project-name" className="block text-[11px] text-[#7C889F] mb-1">
                  Nome do projeto
                </label>
                <input
                  id="mobile-project-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => onProjectNameChange(e.target.value)}
                  className="w-full rounded border border-[#2A3244] bg-[#0B0E14] px-2 py-1 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  onEnterFullscreen();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2432]"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Tela Cheia (Apresentar aqui)</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  jsonInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2432]"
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
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2432]"
              >
                <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Exportar Apresentação (.json)</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  txtInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2432]"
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
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2432] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Exportar Letra (.txt)</span>
              </button>
            </div>
          )}
        </div>

        <div aria-hidden="true" className="hidden md:block h-5 w-px bg-[#232936] mx-1" />

        {/* Live Output Overrides: Blackout (B) & Clear (C) */}
        <button
          type="button"
          onClick={onToggleBlackout}
          aria-pressed={isBlackout}
          aria-label="Blackout (atalho B)"
          title="Atalho: B — Tela preta (oculta texto e fundo)"
          className={`flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            isBlackout
              ? 'border-red-500/80 bg-red-600 text-white'
              : 'border-[#262D3D] bg-[#161A23] text-[#CBD5E1] hover:border-[#364057] hover:text-white'
          }`}
        >
          <MonitorOff className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Blackout</span>
          <span className="font-mono-tabular text-[11px] opacity-75">B</span>
        </button>

        <button
          type="button"
          onClick={onToggleClear}
          aria-pressed={isCleared}
          aria-label="Limpar texto (atalho C)"
          title="Atalho: C — Limpar texto (mantém o fundo)"
          className={`flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            isCleared
              ? 'border-amber-500/80 bg-amber-600 text-white'
              : 'border-[#262D3D] bg-[#161A23] text-[#CBD5E1] hover:border-[#364057] hover:text-white'
          }`}
        >
          <Eraser className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Limpar</span>
          <span className="font-mono-tabular text-[11px] opacity-75">C</span>
        </button>

        <div aria-hidden="true" className="hidden sm:block h-5 w-px bg-[#232936] mx-1" />

        {/* PC Multi-Screen Display Manager Popover */}
        <div className="relative">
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
            <span className="hidden sm:inline">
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
          className="flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Apresentar</span>
          <span className="hidden md:inline font-mono-tabular text-[10px] text-blue-100">F5</span>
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
  );
}
