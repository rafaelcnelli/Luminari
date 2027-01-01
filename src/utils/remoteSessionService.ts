import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BibleProjectionPayload,
  BibleSettings,
  LiveProjectionState,
  Presentation,
  SlideStyle,
  Song,
} from '../types/presentation';
import { createDefaultBibleSettings } from './bibleData';
import { cloneStyle } from './styleResolver';

export interface RemoteSessionMeta {
  sessionId: string;
  ownerId: string;
  ownerName: string;
  projectName: string;
  status: 'active' | 'closed';
  hostDeviceLabel: string;
  allowCollaborators: boolean;
}

export interface RemoteSessionMember {
  uid: string;
  displayName: string;
  role: 'host' | 'controller';
  deviceLabel: string;
}

export interface RemoteLiveDoc {
  sessionId: string;
  ownerId: string;
  updatedBy: string;
  updatedByClient: string;
  songId: string;
  songTitle: string;
  styleMode: 'global' | 'custom';
  slideIndex: number;
  totalSlides: number;
  slideText: string;
  style: SlideStyle;
  wordOverrides: LiveProjectionState['wordOverrides'];
  usedFonts: string[];
  isBlackout: boolean;
  isCleared: boolean;
  revision: number;
  bible: BibleProjectionPayload | null;
}

export interface RemoteConfigDoc {
  sessionId: string;
  ownerId: string;
  updatedBy: string;
  updatedByClient: string;
  projectName: string;
  autoAdvanceNextSong: boolean;
  globalStyle: SlideStyle;
  bibleSettings: BibleSettings;
  songOrder: string[];
}

export interface RemoteSongPayload extends Song {
  orderIndex: number;
  updatedByClient: string;
}

const SESSION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CLIENT_ID_STORAGE_KEY = 'luminastage_remote_client_id_v1';
const LAST_SESSION_STORAGE_KEY = 'luminastage_last_remote_session_v1';
const MAX_IMAGE_DATA_URL_LENGTH = 45000;

export function generateSessionCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i++) {
    code += SESSION_CODE_ALPHABET[bytes[i] % SESSION_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeSessionCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function isValidSessionCodeFormat(code: string): boolean {
  return /^[A-Z0-9_-]{6,32}$/.test(code);
}

export function getOrCreateClientId(): string {
  try {
    const existing = window.sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const created = `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function saveLastSessionId(sessionId: string | null): void {
  try {
    if (!sessionId) {
      window.localStorage.removeItem(LAST_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LAST_SESSION_STORAGE_KEY, sessionId);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastSessionId(): string | null {
  try {
    const val = window.localStorage.getItem(LAST_SESSION_STORAGE_KEY);
    if (val && isValidSessionCodeFormat(val)) return val;
    return null;
  } catch {
    return null;
  }
}

export function detectDefaultDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'PC · Telão';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|android.*mobile|mobile/.test(ua)) return 'Celular';
  if (/ipad|tablet|android/.test(ua)) return 'Tablet';
  return 'PC · Telão';
}

export function buildRemoteJoinUrl(sessionId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('mode');
  url.searchParams.set('session', sessionId);
  return url.toString();
}

export function sanitizeIdForCloud(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

export function clampString(raw: string, maxLength: number, fallback = ''): string {
  const trimmed = raw.slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

/**
 * Firestore does not accept `undefined` anywhere inside maps or arrays.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefinedDeep(v);
    }
  }
  return out as T;
}

/**
 * Keeps synced styles compact and safe for Firestore's 1MB document limit
 * by omitting oversized local base64 background images.
 */
export function sanitizeStyleForCloud(style: SlideStyle): SlideStyle {
  const cloned = cloneStyle(style);
  if (
    cloned.background.imageUrl &&
    cloned.background.imageUrl.length > MAX_IMAGE_DATA_URL_LENGTH
  ) {
    cloned.background.imageUrl = null;
    if (cloned.background.type === 'image') {
      cloned.background.type = 'gradient';
    }
  }
  return stripUndefinedDeep(cloned);
}

function sanitizeSlideOverridesForCloud(
  overrides: Song['slideOverrides'],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(overrides ?? {})) {
    if (!val) continue;
    const entry: Record<string, unknown> = {};
    if (val.styleOverride) {
      entry.styleOverride = sanitizeStyleForCloud(val.styleOverride);
    }
    if (val.wordOverrides && Object.keys(val.wordOverrides).length > 0) {
      entry.wordOverrides = stripUndefinedDeep(val.wordOverrides);
    }
    if (Object.keys(entry).length > 0) {
      out[String(key)] = entry;
    }
  }
  return out;
}

function getSafeDisplayName(user: User): string {
  const name = (user.displayName || 'Operador').trim();
  return clampString(name, 100, 'Operador');
}

function buildLiveDocPayload({
  sessionId,
  ownerId,
  userId,
  clientId,
  liveState,
}: {
  sessionId: string;
  ownerId: string;
  userId: string;
  clientId: string;
  liveState: LiveProjectionState;
}) {
  const cleanFonts = Array.from(
    new Set(
      (liveState.usedFonts ?? [])
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .map((f) => f.trim().slice(0, 128)),
    ),
  ).slice(0, 20);

  return {
    sessionId,
    ownerId,
    updatedBy: userId,
    updatedByClient: clampString(clientId, 64, 'client'),
    songId: liveState.songId ? sanitizeIdForCloud(liveState.songId, 'song') : '',
    songTitle: clampString(liveState.songTitle || '', 160, ''),
    styleMode: liveState.styleMode === 'custom' ? 'custom' : 'global',
    slideIndex: Math.max(0, Math.min(500, Math.trunc(liveState.slideIndex || 0))),
    totalSlides: Math.max(0, Math.min(500, Math.trunc(liveState.totalSlides || 0))),
    slideText: clampString(liveState.slideText || '', 4000, ''),
    style: sanitizeStyleForCloud(liveState.style),
    wordOverrides: stripUndefinedDeep(liveState.wordOverrides ?? {}),
    usedFonts: cleanFonts,
    isBlackout: Boolean(liveState.isBlackout),
    isCleared: Boolean(liveState.isCleared),
    revision: Math.max(0, Math.min(10000000, Math.trunc(liveState.revision || 0))),
    bible: liveState.bible ? stripUndefinedDeep(liveState.bible) : null,
    updatedAt: serverTimestamp(),
  };
}

function buildConfigDocPayload({
  sessionId,
  ownerId,
  userId,
  clientId,
  presentation,
}: {
  sessionId: string;
  ownerId: string;
  userId: string;
  clientId: string;
  presentation: Presentation;
}) {
  const songOrder = presentation.songs
    .slice(0, 100)
    .map((s) => sanitizeIdForCloud(s.id, 'song'));

  return {
    sessionId,
    ownerId,
    updatedBy: userId,
    updatedByClient: clampString(clientId, 64, 'client'),
    projectName: clampString(presentation.projectName.trim() || 'Culto Ao Vivo', 140, 'Culto Ao Vivo'),
    autoAdvanceNextSong: Boolean(presentation.autoAdvanceNextSong),
    globalStyle: sanitizeStyleForCloud(presentation.globalStyle),
    bibleSettings: stripUndefinedDeep(
      presentation.bibleSettings ?? createDefaultBibleSettings(),
    ),
    songOrder,
    updatedAt: serverTimestamp(),
  };
}

function buildSongDocPayload({
  sessionId,
  ownerId,
  userId,
  clientId,
  song,
  orderIndex,
}: {
  sessionId: string;
  ownerId: string;
  userId: string;
  clientId: string;
  song: Song;
  orderIndex: number;
}) {
  const safeSongId = sanitizeIdForCloud(song.id, 'song');
  return {
    sessionId,
    ownerId,
    updatedBy: userId,
    updatedByClient: clampString(clientId, 64, 'client'),
    id: safeSongId,
    title: clampString(song.title.trim() || 'Sem título', 160, 'Sem título'),
    lyrics: clampString(song.lyrics || '', 40000, ''),
    splitMode: song.splitMode === 'single-newline' ? 'single-newline' : 'double-newline',
    styleMode: song.styleMode === 'custom' ? 'custom' : 'global',
    customStyle: song.customStyle ? sanitizeStyleForCloud(song.customStyle) : null,
    slideOverrides: sanitizeSlideOverridesForCloud(song.slideOverrides),
    orderIndex: Math.max(0, Math.min(200, Math.trunc(orderIndex))),
    updatedAt: serverTimestamp(),
  };
}

export async function createRemoteSession({
  user,
  clientId,
  presentation,
  liveState,
  deviceLabel,
  allowCollaborators = true,
}: {
  user: User;
  clientId: string;
  presentation: Presentation;
  liveState: LiveProjectionState;
  deviceLabel: string;
  allowCollaborators?: boolean;
}): Promise<RemoteSessionMeta> {
  const sessionId = generateSessionCode(6);
  const sessionPath = `remoteSessions/${sessionId}`;
  const ownerName = getSafeDisplayName(user);
  const projectName = clampString(
    presentation.projectName.trim() || 'Culto Ao Vivo',
    140,
    'Culto Ao Vivo',
  );
  const safeDeviceLabel = clampString(deviceLabel.trim() || 'PC · Telão', 80, 'PC · Telão');

  // Step 1: Create parent session doc first so Master Gate exists() passes for subcollections
  try {
    await setDoc(doc(db, 'remoteSessions', sessionId), {
      ownerId: user.uid,
      ownerName,
      projectName,
      status: 'active',
      hostDeviceLabel: safeDeviceLabel,
      allowCollaborators,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, sessionPath);
  }

  // Step 2: Populate host membership, initial live state, config, and setlist songs atomically
  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'remoteSessions', sessionId, 'members', user.uid), {
      uid: user.uid,
      displayName: ownerName,
      role: 'host',
      deviceLabel: clampString(safeDeviceLabel, 60, 'PC · Telão'),
      joinedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });

    batch.set(
      doc(db, 'remoteSessions', sessionId, 'state', 'config'),
      buildConfigDocPayload({
        sessionId,
        ownerId: user.uid,
        userId: user.uid,
        clientId,
        presentation,
      }),
    );

    batch.set(
      doc(db, 'remoteSessions', sessionId, 'state', 'live'),
      buildLiveDocPayload({
        sessionId,
        ownerId: user.uid,
        userId: user.uid,
        clientId,
        liveState,
      }),
    );

    const songsToSync = presentation.songs.slice(0, 100);
    songsToSync.forEach((song, idx) => {
      const safeSongId = sanitizeIdForCloud(song.id, 'song');
      batch.set(
        doc(db, 'remoteSessions', sessionId, 'songs', safeSongId),
        buildSongDocPayload({
          sessionId,
          ownerId: user.uid,
          userId: user.uid,
          clientId,
          song,
          orderIndex: idx,
        }),
      );
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${sessionPath}/bootstrap`);
  }

  saveLastSessionId(sessionId);
  return {
    sessionId,
    ownerId: user.uid,
    ownerName,
    projectName,
    status: 'active',
    hostDeviceLabel: safeDeviceLabel,
    allowCollaborators,
  };
}

export async function joinRemoteSession({
  user,
  rawSessionId,
  deviceLabel,
}: {
  user: User;
  rawSessionId: string;
  deviceLabel: string;
}): Promise<RemoteSessionMeta> {
  const sessionId = normalizeSessionCode(rawSessionId);
  if (!isValidSessionCodeFormat(sessionId)) {
    throw new Error('Código de sala inválido. Use os 6 caracteres exibidos no PC.');
  }

  const sessionPath = `remoteSessions/${sessionId}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'remoteSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, sessionPath);
  }

  if (!snap.exists()) {
    throw new Error('Sala não encontrada. Verifique o código exibido no PC.');
  }

  const data = snap.data();
  if (data.status !== 'active') {
    throw new Error('Esta sessão remota já foi encerrada pelo PC.');
  }

  const isOwner = data.ownerId === user.uid;
  if (!isOwner && !data.allowCollaborators) {
    throw new Error('Esta sala está restrita apenas à conta Google do apresentador.');
  }

  const memberPath = `remoteSessions/${sessionId}/members/${user.uid}`;
  const memberRef = doc(db, 'remoteSessions', sessionId, 'members', user.uid);
  const displayName = getSafeDisplayName(user);
  const safeDeviceLabel = clampString(deviceLabel.trim() || 'Celular', 60, 'Celular');

  try {
    const existingMember = await getDoc(memberRef);
    if (existingMember.exists()) {
      await updateDoc(memberRef, {
        displayName,
        deviceLabel: safeDeviceLabel,
        lastSeenAt: serverTimestamp(),
      });
    } else {
      await setDoc(memberRef, {
        uid: user.uid,
        displayName,
        role: isOwner ? 'host' : 'controller',
        deviceLabel: safeDeviceLabel,
        joinedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }

  saveLastSessionId(sessionId);
  return {
    sessionId,
    ownerId: String(data.ownerId),
    ownerName: String(data.ownerName || 'Operador'),
    projectName: String(data.projectName || 'Culto Ao Vivo'),
    status: 'active',
    hostDeviceLabel: String(data.hostDeviceLabel || 'PC · Telão'),
    allowCollaborators: Boolean(data.allowCollaborators),
  };
}

export async function listMyActiveSessions(uid: string): Promise<RemoteSessionMeta[]> {
  const path = 'remoteSessions';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(15));
    const snap = await getDocs(q);
    const active: RemoteSessionMeta[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.status === 'active') {
        active.push({
          sessionId: docSnap.id,
          ownerId: String(d.ownerId),
          ownerName: String(d.ownerName || 'Operador'),
          projectName: String(d.projectName || 'Culto Ao Vivo'),
          status: 'active',
          hostDeviceLabel: String(d.hostDeviceLabel || 'PC · Telão'),
          allowCollaborators: Boolean(d.allowCollaborators),
        });
      }
    });
    return active;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function pushRemoteLiveState({
  sessionId,
  ownerId,
  userId,
  clientId,
  liveState,
}: {
  sessionId: string;
  ownerId: string;
  userId: string;
  clientId: string;
  liveState: LiveProjectionState;
}): Promise<void> {
  const path = `remoteSessions/${sessionId}/state/live`;
  try {
    await setDoc(
      doc(db, 'remoteSessions', sessionId, 'state', 'live'),
      buildLiveDocPayload({ sessionId, ownerId, userId, clientId, liveState }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushRemoteConfig({
  sessionId,
  ownerId,
  userId,
  clientId,
  presentation,
}: {
  sessionId: string;
  ownerId: string;
  userId: string;
  clientId: string;
  presentation: Presentation;
}): Promise<void> {
  const path = `remoteSessions/${sessionId}/state/config`;
  try {
    await setDoc(
      doc(db, 'remoteSessions', sessionId, 'state', 'config'),
      buildConfigDocPayload({ sessionId, ownerId, userId, clientId, presentation }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushRemoteSong({
  sessionId,
  ownerId,
  userId,
  clientId,
  song,
  orderIndex,
}: {
  sessionId: string;
  ownerId: string;
  userId: string;
  clientId: string;
  song: Song;
  orderIndex: number;
}): Promise<void> {
  const safeSongId = sanitizeIdForCloud(song.id, 'song');
  const path = `remoteSessions/${sessionId}/songs/${safeSongId}`;
  try {
    await setDoc(
      doc(db, 'remoteSessions', sessionId, 'songs', safeSongId),
      buildSongDocPayload({ sessionId, ownerId, userId, clientId, song, orderIndex }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRemoteSong(sessionId: string, songId: string): Promise<void> {
  const safeSongId = sanitizeIdForCloud(songId, 'song');
  const path = `remoteSessions/${sessionId}/songs/${safeSongId}`;
  try {
    await deleteDoc(doc(db, 'remoteSessions', sessionId, 'songs', safeSongId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateSessionAllowCollaborators(
  sessionId: string,
  allowCollaborators: boolean,
): Promise<void> {
  const path = `remoteSessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'remoteSessions', sessionId), {
      allowCollaborators,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function closeRemoteSession(sessionId: string): Promise<void> {
  const path = `remoteSessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'remoteSessions', sessionId), {
      status: 'closed',
      updatedAt: serverTimestamp(),
    });
    saveLastSessionId(null);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveRemoteSession(sessionId: string, uid: string): Promise<void> {
  const path = `remoteSessions/${sessionId}/members/${uid}`;
  try {
    await deleteDoc(doc(db, 'remoteSessions', sessionId, 'members', uid));
    saveLastSessionId(null);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeSessionMember(sessionId: string, memberUid: string): Promise<void> {
  const path = `remoteSessions/${sessionId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'remoteSessions', sessionId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToRemoteSession({
  sessionId,
  onSession,
  onLiveState,
  onConfig,
  onSongs,
  onMembers,
  onError,
}: {
  sessionId: string;
  onSession: (session: RemoteSessionMeta | null) => void;
  onLiveState: (live: RemoteLiveDoc) => void;
  onConfig: (config: RemoteConfigDoc) => void;
  onSongs: (songs: RemoteSongPayload[]) => void;
  onMembers: (members: RemoteSessionMember[]) => void;
  onError: (err: Error) => void;
}): Unsubscribe {
  const sessionPath = `remoteSessions/${sessionId}`;
  const unsubSession = onSnapshot(
    doc(db, 'remoteSessions', sessionId),
    (snap) => {
      if (!snap.exists()) {
        onSession(null);
        return;
      }
      const d = snap.data();
      onSession({
        sessionId: snap.id,
        ownerId: String(d.ownerId),
        ownerName: String(d.ownerName || 'Operador'),
        projectName: String(d.projectName || 'Culto Ao Vivo'),
        status: d.status === 'closed' ? 'closed' : 'active',
        hostDeviceLabel: String(d.hostDeviceLabel || 'PC · Telão'),
        allowCollaborators: Boolean(d.allowCollaborators),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, sessionPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const livePath = `remoteSessions/${sessionId}/state/live`;
  const unsubLive = onSnapshot(
    doc(db, 'remoteSessions', sessionId, 'state', 'live'),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onLiveState({
        sessionId: String(d.sessionId),
        ownerId: String(d.ownerId),
        updatedBy: String(d.updatedBy),
        updatedByClient: String(d.updatedByClient || ''),
        songId: String(d.songId || ''),
        songTitle: String(d.songTitle || ''),
        styleMode: d.styleMode === 'custom' ? 'custom' : 'global',
        slideIndex: Number(d.slideIndex ?? 0),
        totalSlides: Number(d.totalSlides ?? 0),
        slideText: String(d.slideText || ''),
        style: d.style as SlideStyle,
        wordOverrides: (d.wordOverrides ?? {}) as LiveProjectionState['wordOverrides'],
        usedFonts: Array.isArray(d.usedFonts) ? (d.usedFonts as string[]) : [],
        isBlackout: Boolean(d.isBlackout),
        isCleared: Boolean(d.isCleared),
        revision: Number(d.revision ?? 0),
        bible: (d.bible ?? null) as BibleProjectionPayload | null,
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, livePath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const configPath = `remoteSessions/${sessionId}/state/config`;
  const unsubConfig = onSnapshot(
    doc(db, 'remoteSessions', sessionId, 'state', 'config'),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onConfig({
        sessionId: String(d.sessionId),
        ownerId: String(d.ownerId),
        updatedBy: String(d.updatedBy),
        updatedByClient: String(d.updatedByClient || ''),
        projectName: String(d.projectName || 'Culto Ao Vivo'),
        autoAdvanceNextSong: Boolean(d.autoAdvanceNextSong),
        globalStyle: d.globalStyle as SlideStyle,
        bibleSettings: (d.bibleSettings ?? createDefaultBibleSettings()) as BibleSettings,
        songOrder: Array.isArray(d.songOrder) ? (d.songOrder as string[]) : [],
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, configPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const songsPath = `remoteSessions/${sessionId}/songs`;
  const unsubSongs = onSnapshot(
    query(collection(db, 'remoteSessions', sessionId, 'songs'), limit(100)),
    (snap) => {
      const list: RemoteSongPayload[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: String(d.id || docSnap.id),
          title: String(d.title || 'Sem título'),
          lyrics: String(d.lyrics || ''),
          splitMode: d.splitMode === 'single-newline' ? 'single-newline' : 'double-newline',
          styleMode: d.styleMode === 'custom' ? 'custom' : 'global',
          customStyle: (d.customStyle ?? null) as SlideStyle | null,
          slideOverrides: (d.slideOverrides ?? {}) as Song['slideOverrides'],
          orderIndex: Number(d.orderIndex ?? 0),
          updatedByClient: String(d.updatedByClient || ''),
        });
      });
      list.sort((a, b) => a.orderIndex - b.orderIndex);
      onSongs(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, songsPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const membersPath = `remoteSessions/${sessionId}/members`;
  const unsubMembers = onSnapshot(
    query(collection(db, 'remoteSessions', sessionId, 'members'), limit(20)),
    (snap) => {
      const list: RemoteSessionMember[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          uid: String(d.uid || docSnap.id),
          displayName: String(d.displayName || 'Operador'),
          role: d.role === 'host' ? 'host' : 'controller',
          deviceLabel: String(d.deviceLabel || 'Aparelho'),
        });
      });
      onMembers(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, membersPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  return () => {
    unsubSession();
    unsubLive();
    unsubConfig();
    unsubSongs();
    unsubMembers();
  };
}
