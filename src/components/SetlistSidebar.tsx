import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Globe,
  GripVertical,
  Music,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Song, SongStyleMode } from '../types/presentation';
import { parseLyricsToSlides } from '../utils/slideParser';
import { hasSlideCustomization } from '../utils/styleResolver';

interface SetlistSidebarProps {
  songs: Song[];
  selectedSongId: string | null;
  liveSongId: string | null;
  autoAdvanceNextSong: boolean;
  onSelectSong: (songId: string) => void;
  onSetSongStyleMode: (songId: string, mode: SongStyleMode) => void;
  onAddSong: () => void;
  onRenameSong: (songId: string, newTitle: string) => void;
  onDuplicateSong: (songId: string) => void;
  onDeleteSong: (songId: string) => void;
  onReorderSongs: (fromIndex: number, toIndex: number) => void;
  onToggleAutoAdvance: (value: boolean) => void;
}

export function SetlistSidebar({
  songs,
  selectedSongId,
  liveSongId,
  autoAdvanceNextSong,
  onSelectSong,
  onSetSongStyleMode,
  onAddSong,
  onRenameSong,
  onDuplicateSong,
  onDeleteSong,
  onReorderSongs,
  onToggleAutoAdvance,
}: SetlistSidebarProps) {
  const [editingSongId, setEditingSongId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const startRename = (song: Song) => {
    setEditingSongId(song.id);
    setDraftTitle(song.title);
  };

  const commitRename = () => {
    if (editingSongId && draftTitle.trim()) {
      onRenameSong(editingSongId, draftTitle.trim());
    }
    setEditingSongId(null);
  };

  const cancelRename = () => {
    setEditingSongId(null);
  };

  return (
    <aside
      aria-label="Setlist de músicas"
      className="flex h-full flex-col border-r border-[#232936] bg-[#11141B]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#232936] px-4 py-3">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-white">Setlist</h2>
          <span className="font-mono-tabular text-xs text-[#7C889F]">
            {songs.length} {songs.length === 1 ? 'música' : 'músicas'}
          </span>
        </div>
        <button
          type="button"
          onClick={onAddSong}
          className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181D29] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3E4B66] hover:bg-[#202737] hover:text-white whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Nova</span>
        </button>
      </div>

      {/* Song list */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {songs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#2A3244] px-4 py-10 text-center">
            <Music className="mb-2.5 h-6 w-6 text-[#64748B]" />
            <p className="text-xs font-medium text-[#CBD5E1]">Nenhuma música no setlist</p>
            <p className="mt-1 text-xs text-[#7C889F]">
              Adicione uma música ou importe um arquivo .txt para começar.
            </p>
            <button
              type="button"
              onClick={onAddSong}
              className="mt-4 flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar música</span>
            </button>
          </div>
        ) : (
          songs.map((song, idx) => {
            const slideCount = parseLyricsToSlides(song.lyrics, song.splitMode).length;
            const isSelected = song.id === selectedSongId;
            const isLive = song.id === liveSongId;
            const isEditing = editingSongId === song.id;
            const isCustom = song.styleMode === 'custom';
            const customSlideCount = Object.values(song.slideOverrides).filter((ov) =>
              hasSlideCustomization(ov),
            ).length;

            return (
              <div
                key={song.id}
                draggable={!isEditing}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    onReorderSongs(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`group rounded-lg border transition-colors ${
                  isSelected
                    ? 'border-[#3B4B6B] bg-[#191F2E]'
                    : 'border-transparent bg-transparent hover:border-[#232936] hover:bg-[#151923]'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 p-2">
                    <input
                      type="text"
                      value={draftTitle}
                      autoFocus
                      aria-label={`Renomear ${song.title}`}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') cancelRename();
                      }}
                      className="min-w-0 flex-1 rounded border border-blue-500 bg-[#0D1017] px-2 py-1 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      aria-label="Salvar novo nome"
                      className="rounded p-1 text-emerald-400 hover:bg-[#232B3D]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelRename}
                      aria-label="Cancelar renomeação"
                      className="rounded p-1 text-[#94A3B8] hover:bg-[#232B3D]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="p-2">
                    <div className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 cursor-grab text-[#4B5568] opacity-60 group-hover:opacity-100"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectSong(song.id)}
                        onDoubleClick={() => startRename(song)}
                        className="min-w-0 flex-1 text-left focus:outline-none"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-[11px] text-[#64748B]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate text-[13px] font-semibold text-[#F1F5F9]">
                            {song.title}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#7C889F]">
                          <span className="font-mono-tabular">
                            {slideCount} {slideCount === 1 ? 'slide' : 'slides'}
                          </span>
                          {isLive && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-400">NO AR</span>
                            </>
                          )}
                        </div>
                      </button>
                    </div>

                    {/* Direct 1-click Global vs Custom Mode Toggle per song */}
                    <div className="mt-2 flex items-center justify-between gap-1.5 pl-5">
                      <button
                        type="button"
                        onClick={() => onSetSongStyleMode(song.id, isCustom ? 'global' : 'custom')}
                        aria-label={`Alternar modo visual de "${song.title}" para ${
                          isCustom ? 'Padrão Global' : 'Versão Personalizada'
                        }`}
                        title={
                          isCustom
                            ? 'Clique para alternar para Padrão Global (sua personalização permanece salva)'
                            : 'Clique para ativar a Versão Personalizada desta música'
                        }
                        className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
                          isCustom
                            ? 'border-purple-500/50 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                            : 'border-[#283144] bg-[#0E121A] text-[#8E9BB0] hover:border-[#3D4B66] hover:text-white'
                        }`}
                      >
                        {isCustom ? (
                          <>
                            <Sparkles className="h-2.5 w-2.5" />
                            <span>
                              Personalizada{customSlideCount > 0 ? ` (${customSlideCount})` : ''}
                            </span>
                          </>
                        ) : (
                          <>
                            <Globe className="h-2.5 w-2.5" />
                            <span>Padrão Global</span>
                          </>
                        )}
                      </button>

                      {/* Action row */}
                      <div
                        className={`flex items-center gap-0.5 ${
                          isSelected
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                        } transition-opacity`}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onReorderSongs(idx, idx - 1)}
                          aria-label={`Mover '${song.title}' para cima`}
                          title="Mover para cima"
                          className="rounded p-1 text-[#94A3B8] hover:bg-[#232B3D] hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === songs.length - 1}
                          onClick={() => onReorderSongs(idx, idx + 1)}
                          aria-label={`Mover '${song.title}' para baixo`}
                          title="Mover para baixo"
                          className="rounded p-1 text-[#94A3B8] hover:bg-[#232B3D] hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(song)}
                          aria-label={`Renomear '${song.title}'`}
                          title="Renomear"
                          className="rounded p-1 text-[#94A3B8] hover:bg-[#232B3D] hover:text-white"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateSong(song.id)}
                          aria-label={`Duplicar '${song.title}'`}
                          title="Duplicar"
                          className="rounded p-1 text-[#94A3B8] hover:bg-[#232B3D] hover:text-white"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSong(song.id)}
                          aria-label={`Excluir '${song.title}'`}
                          title="Excluir"
                          className="rounded p-1 text-[#94A3B8] hover:bg-red-950/70 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Auto-advance preference */}
      <div className="border-t border-[#232936] px-4 py-3">
        <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-[#94A3B8]">
          <span className="leading-snug">Avançar próxima música ao fim</span>
          <input
            type="checkbox"
            checked={autoAdvanceNextSong}
            onChange={(e) => onToggleAutoAdvance(e.target.checked)}
            className="h-4 w-4 rounded border-[#334155] bg-[#0D1017] accent-blue-600"
          />
        </label>
      </div>
    </aside>
  );
}
