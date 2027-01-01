import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Laptop,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  MonitorCheck,
  Power,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  buildRemoteJoinUrl,
  normalizeSessionCode,
  type RemoteSessionMember,
  type RemoteSessionMeta,
} from '../utils/remoteSessionService';

interface RemoteControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  activeSession: RemoteSessionMeta | null;
  members: RemoteSessionMember[];
  myActiveSessions: RemoteSessionMeta[];
  loadingSessions: boolean;
  isBusy: boolean;
  errorText: string | null;
  initialJoinCode?: string;
  secondScreenConnected: boolean;
  onOpenSecondScreen: () => void;
  onCreateSession: (allowCollaborators: boolean) => Promise<void>;
  onJoinSession: (code: string) => Promise<void>;
  onRefreshMySessions: () => Promise<void>;
  onToggleAllowCollaborators: (allow: boolean) => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
  onCloseSession: () => Promise<void>;
  onLeaveSession: () => Promise<void>;
}

export function RemoteControlModal({
  isOpen,
  onClose,
  user,
  authReady,
  onSignIn,
  onSignOut,
  activeSession,
  members,
  myActiveSessions,
  loadingSessions,
  isBusy,
  errorText,
  initialJoinCode = '',
  secondScreenConnected,
  onOpenSecondScreen,
  onCreateSession,
  onJoinSession,
  onRefreshMySessions,
  onToggleAllowCollaborators,
  onRemoveMember,
  onCloseSession,
  onLeaveSession,
}: RemoteControlModalProps) {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [allowCollaboratorsDraft, setAllowCollaboratorsDraft] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(normalizeSessionCode(initialJoinCode));
    }
  }, [initialJoinCode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    let cancelled = false;
    if (!activeSession) {
      setQrDataUrl(null);
      return;
    }
    const joinUrl = buildRemoteJoinUrl(activeSession.sessionId);
    QRCode.toDataURL(joinUrl, {
      width: 220,
      margin: 2,
      color: {
        dark: '#0B0E14',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSession]);

  if (!isOpen) return null;

  const isHost = Boolean(user && activeSession && activeSession.ownerId === user.uid);
  const joinUrl = activeSession ? buildRemoteJoinUrl(activeSession.sessionId) : '';

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Controle Remoto entre PC e Celular"
      data-testid="remote-control-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#262E40] bg-[#11151E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#222938] bg-[#0D1017] px-4 py-3">
          <div className="flex items-center gap-2">
            <Wifi
              className={`h-4 w-4 ${activeSession ? 'text-emerald-400' : 'text-blue-400'}`}
            />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Controle Remoto (PC ↔ Celular)
              </h2>
              <p className="text-[11px] text-[#8E9BB0]">
                Controle o telão conectado ao PC direto do celular em tempo real
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar controle remoto"
            className="rounded-md p-1.5 text-[#94A3B8] hover:bg-[#1B2232] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {errorText && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-2 text-xs text-red-200"
            >
              {errorText}
            </div>
          )}

          {!authReady ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#94A3B8]">
              <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
              <span>Verificando conexão com a nuvem...</span>
            </div>
          ) : !user ? (
            /* Step 1: Google Sign-In Gate */
            <div className="space-y-4 py-2">
              {initialJoinCode && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-100">
                  <div>
                    <p className="font-semibold text-emerald-300">
                      Sala {normalizeSessionCode(initialJoinCode)} detectada
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-200/80">
                      Entre com sua conta Google para conectar automaticamente ao telão do PC.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#242C3D] bg-[#0C0F16] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
                      Como funciona com o Datashow no PC
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
                      1. No PC ligado ao datashow, entre com sua conta Google, crie uma sala e
                      abra a Segunda Tela.
                      <br />
                      2. No celular, escaneie o QR Code ou digite o código da sala para passar
                      slides, projetar Bíblia e acionar Blackout à distância.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="remote-google-signin-btn"
                  disabled={isBusy}
                  onClick={() => void onSignIn()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  <span>
                    {initialJoinCode
                      ? `Entrar com Google e Conectar na Sala ${normalizeSessionCode(initialJoinCode)}`
                      : 'Entrar com Google para Parear Aparelhos'}
                  </span>
                </button>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#1E2432] bg-[#0D1017] px-3 py-2.5 text-[11px] text-[#7C889F]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  A sincronização funciona em tempo real por nuvem — PC e celular não precisam
                  estar na mesma rede Wi-Fi.
                </span>
              </div>
            </div>
          ) : !activeSession ? (
            /* Step 2: Signed In — Create Room (PC Host) OR Join Room (Phone Controller) */
            <div className="space-y-4">
              {/* Signed-in user bar */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#222938] bg-[#0D1017] px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {user.displayName || 'Conta Conectada'}
                  </p>
                  <p className="truncate text-[11px] text-[#7C889F]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="flex shrink-0 items-center gap-1 rounded-md border border-[#2A3244] bg-[#161B26] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:text-white"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Sair</span>
                </button>
              </div>

              {/* Quick Reconnect to user's own active rooms */}
              {myActiveSessions.length > 0 && (
                <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                      <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Suas salas ativas agora</span>
                    </span>
                    <button
                      type="button"
                      disabled={loadingSessions}
                      onClick={() => void onRefreshMySessions()}
                      className="rounded p-1 text-emerald-300/80 hover:bg-emerald-500/15 hover:text-emerald-200"
                      aria-label="Atualizar salas ativas"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingSessions ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {myActiveSessions.map((sess) => (
                      <div
                        key={sess.sessionId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-[#0D1119] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular rounded bg-emerald-600/25 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-emerald-200">
                              {sess.sessionId}
                            </span>
                            <span className="truncate text-xs font-medium text-white">
                              {sess.projectName}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-[#8E9BB0]">
                            Host: {sess.hostDeviceLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onJoinSession(sess.sessionId)}
                          className="shrink-0 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          Conectar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Card A: Join Existing Room (Phone controlling PC) */}
              <div className="space-y-2.5 rounded-xl border border-[#242C3D] bg-[#0D1017] p-3.5">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-blue-400" />
                  <h3 className="text-xs font-semibold text-white">
                    Conectar a um PC (Controlar pelo Celular)
                  </h3>
                </div>
                <p className="text-[11px] text-[#8E9BB0]">
                  Digite o código de 6 dígitos exibido no PC conectado ao datashow:
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCode.trim()) void onJoinSession(joinCode);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    data-testid="remote-join-code-input"
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeSessionCode(e.target.value))}
                    placeholder="Ex: A7K9P2"
                    maxLength={12}
                    className="min-w-0 flex-1 rounded-lg border border-[#2B3448] bg-[#090B0F] px-3 py-2 font-mono-tabular text-sm font-bold tracking-widest text-white uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-[#5B677E] focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    data-testid="remote-join-session-btn"
                    disabled={isBusy || joinCode.trim().length < 6}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
                  >
                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    <span>Conectar</span>
                  </button>
                </form>
              </div>

              {/* Card B: Create New Room (PC hosting Datashow) */}
              <div className="space-y-2.5 rounded-xl border border-[#242C3D] bg-[#0D1017] p-3.5">
                <div className="flex items-center gap-2">
                  <Laptop className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-semibold text-white">
                    Iniciar Sala neste PC (Conectado ao Datashow)
                  </h3>
                </div>
                <p className="text-[11px] text-[#8E9BB0]">
                  Gera um QR Code e código de sala para controlar o setlist, slides e Bíblia deste
                  PC pelo celular.
                </p>

                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={allowCollaboratorsDraft}
                    onChange={(e) => setAllowCollaboratorsDraft(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-blue-500"
                  />
                  <span>Permitir que outros celulares da equipe entrem com o código</span>
                </label>

                <button
                  type="button"
                  data-testid="remote-create-session-btn"
                  disabled={isBusy}
                  onClick={() => void onCreateSession(allowCollaboratorsDraft)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-600/20 px-4 py-2.5 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-600/35 disabled:opacity-50"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <QrCode className="h-4 w-4 text-emerald-300" />
                  )}
                  <span>Iniciar Sessão Remota & Gerar QR Code</span>
                </button>
              </div>
            </div>
          ) : (
            /* Step 3: Active Connected Session */
            <div className="space-y-4">
              {/* Live Room Badge & Code */}
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/15 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                    <span className="text-xs font-semibold text-emerald-200">
                      {isHost ? 'Sessão Ativa · Host (PC / Telão)' : 'Conectado ao PC Ao Vivo'}
                    </span>
                  </div>
                  <span
                    data-testid="remote-active-code"
                    className="font-mono-tabular rounded-md border border-emerald-400/40 bg-[#0B1110] px-2.5 py-1 text-sm font-bold tracking-[0.2em] text-emerald-200"
                  >
                    {activeSession.sessionId}
                  </span>
                </div>

                {/* QR Code + Copy Actions */}
                <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                  {qrDataUrl && (
                    <div className="shrink-0 overflow-hidden rounded-lg border border-[#2C3548] bg-white p-1.5 shadow-md">
                      <img
                        src={qrDataUrl}
                        alt={`QR Code da sala ${activeSession.sessionId}`}
                        className="h-32 w-32 sm:h-36 sm:w-36"
                      />
                    </div>
                  )}

                  <div className="flex min-w-0 flex-1 flex-col gap-2 text-center sm:text-left">
                    <p className="text-xs font-medium text-white">
                      Escaneie no celular para controlar o telão
                    </p>
                    <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                      Tudo que você trocar no celular (slides, Bíblia, Blackout ou Limpar) aparece
                      na hora na Segunda Tela do PC.
                    </p>
                    <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                      <button
                        type="button"
                        onClick={() => void handleCopy(activeSession.sessionId, 'code')}
                        className="flex items-center gap-1.5 rounded-md border border-[#2C3548] bg-[#161C29] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] hover:border-blue-500/60 hover:text-white"
                      >
                        {copiedType === 'code' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-blue-400" />
                        )}
                        <span>{copiedType === 'code' ? 'Código copiado!' : 'Copiar Código'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(joinUrl, 'link')}
                        className="flex items-center gap-1.5 rounded-md border border-[#2C3548] bg-[#161C29] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] hover:border-blue-500/60 hover:text-white"
                      >
                        {copiedType === 'link' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5 text-blue-400" />
                        )}
                        <span>{copiedType === 'link' ? 'Link copiado!' : 'Copiar Link'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Datashow Second-Screen Reminder / Launcher (Host PC convenience) */}
              {isHost && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#252D3F] bg-[#0D1017] px-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <MonitorCheck
                      className={`h-4 w-4 shrink-0 ${
                        secondScreenConnected ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        {secondScreenConnected
                          ? 'Segunda Tela / Datashow conectada'
                          : 'Abra o Telão neste PC para projetar'}
                      </p>
                      <p className="text-[11px] text-[#8E9BB0]">
                        {secondScreenConnected
                          ? 'Pronto! Comandos do celular já vão direto para o datashow.'
                          : 'Deixe a janela do Telão aberta no datashow enquanto controla pelo celular.'}
                      </p>
                    </div>
                  </div>
                  {!secondScreenConnected && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSecondScreen();
                      }}
                      className="flex shrink-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Abrir Telão</span>
                    </button>
                  )}
                </div>
              )}

              {/* Connected Devices List */}
              <div className="space-y-2 rounded-xl border border-[#242C3D] bg-[#0D1017] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#E2E8F0]">
                    <Users className="h-3.5 w-3.5 text-blue-400" />
                    <span>Operadores Conectados ({members.length})</span>
                  </span>
                  {isHost && (
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#94A3B8]">
                      <input
                        type="checkbox"
                        checked={activeSession.allowCollaborators}
                        onChange={(e) => void onToggleAllowCollaborators(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-blue-500"
                      />
                      <span>Permitir equipe</span>
                    </label>
                  )}
                </div>

                <div className="space-y-1">
                  {members.map((m) => (
                    <div
                      key={m.uid}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#1E2432] bg-[#121621] px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {m.role === 'host' ? (
                          <Laptop className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Smartphone className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                        )}
                        <span className="truncate font-medium text-white">{m.displayName}</span>
                        <span className="rounded bg-[#1E2536] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                          {m.deviceLabel}
                        </span>
                      </div>
                      {isHost && m.uid !== user.uid && (
                        <button
                          type="button"
                          onClick={() => void onRemoveMember(m.uid)}
                          aria-label={`Remover ${m.displayName}`}
                          title="Remover acesso deste aparelho"
                          className="rounded p-1 text-[#7C889F] hover:bg-red-950/60 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Disconnect / Close Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {isHost ? (
                  <button
                    type="button"
                    data-testid="remote-close-session-btn"
                    disabled={isBusy}
                    onClick={() => void onCloseSession()}
                    className="flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-600/20 px-3.5 py-2 text-xs font-semibold text-red-200 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-50"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>Encerrar Sessão Remota</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="remote-leave-session-btn"
                    disabled={isBusy}
                    onClick={() => void onLeaveSession()}
                    className="flex items-center gap-1.5 rounded-lg border border-[#334155] bg-[#181E2B] px-3.5 py-2 text-xs font-semibold text-[#E2E8F0] transition-colors hover:bg-[#232C3F] hover:text-white disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Desconectar do PC</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
