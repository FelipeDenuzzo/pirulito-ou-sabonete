/**
 * Gerenciador da Screen Wake Lock API
 * Mantém a tela do celular acesa durante a partida quando suportado pelo navegador.
 */

type WakeLockSentinel = {
  release: () => Promise<void>;
  released: boolean;
  addEventListener: (type: 'release', listener: () => void) => void;
};

class WakeLockManager {
  private sentinel: WakeLockSentinel | null = null;
  private requested: boolean = false;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  public async acquire(): Promise<boolean> {
    if (!this.isSupported()) return false;
    this.requested = true;

    try {
      const nav = navigator as unknown as {
        wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinel> };
      };
      this.sentinel = await nav.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => {
        this.sentinel = null;
      });
      return true;
    } catch (err) {
      console.warn('Não foi possível obter Screen Wake Lock:', err);
      return false;
    }
  }

  public async release(): Promise<void> {
    this.requested = false;
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // Ignorar
      }
      this.sentinel = null;
    }
  }

  /**
   * Chamado quando a página volta a ficar visível
   */
  public async reacquireIfNeeded(): Promise<void> {
    if (this.requested && !this.sentinel) {
      await this.acquire();
    }
  }
}

export const wakeLockManager = new WakeLockManager();
