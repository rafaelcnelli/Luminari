import type { LiveProjectionState, Presentation, ProjectionChannelMessage } from '../types/presentation';

export const PRESENTATION_STORAGE_KEY = 'luminastage_presentation_v1';
export const LIVE_STATE_STORAGE_KEY = 'luminastage_live_state_v1';
export const BROADCAST_CHANNEL_NAME = 'luminastage_projection_channel_v1';

export function savePresentationToStorage(presentation: Presentation): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(PRESENTATION_STORAGE_KEY, JSON.stringify(presentation));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Limite de armazenamento local atingido (tente usar uma imagem de fundo menor).',
    };
  }
}

export function loadPresentationFromStorage(): string | null {
  try {
    return localStorage.getItem(PRESENTATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveLiveStateToStorage(state: LiveProjectionState): void {
  try {
    localStorage.setItem(LIVE_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors for transient live state sync; BroadcastChannel still delivers it.
  }
}

export function loadLiveStateFromStorage(): LiveProjectionState | null {
  try {
    const raw = localStorage.getItem(LIVE_STATE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LiveProjectionState;
  } catch {
    return null;
  }
}

export function createProjectionChannel(
  onMessage: (message: ProjectionChannelMessage) => void,
): {
  post: (message: ProjectionChannelMessage) => void;
  close: () => void;
} {
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<ProjectionChannelMessage>) => {
      if (event.data && typeof event.data === 'object' && 'type' in event.data) {
        onMessage(event.data);
      }
    };
  }

  return {
    post: (message: ProjectionChannelMessage) => {
      if (message.type === 'SYNC_STATE') {
        saveLiveStateToStorage(message.payload);
      }
      channel?.postMessage(message);
    },
    close: () => {
      channel?.close();
    },
  };
}
