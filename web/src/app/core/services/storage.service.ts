import { Injectable, signal } from '@angular/core';

export const MAX_STORAGE_CHARACTERS = 2_000_000;

@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly failureValue = signal(false);
  readonly failure = this.failureValue.asReadonly();

  reportFailure(): void {
    this.failureValue.set(true);
  }

  read<T>(key: string): T | null {
    try {
      if (!globalThis.localStorage) {
        this.failureValue.set(true);
        return null;
      }
      const raw = globalThis.localStorage.getItem(key);
      if (!raw) return null;
      if (raw.length > MAX_STORAGE_CHARACTERS) {
        this.failureValue.set(true);
        return null;
      }
      return JSON.parse(raw) as T;
    } catch {
      this.failureValue.set(true);
      return null;
    }
  }

  has(key: string): boolean {
    try {
      if (!globalThis.localStorage) {
        this.failureValue.set(true);
        return false;
      }
      return globalThis.localStorage.getItem(key) !== null;
    } catch {
      this.failureValue.set(true);
      return false;
    }
  }

  write(key: string, value: unknown): boolean {
    try {
      const serialized = JSON.stringify(value);
      if (
        serialized === undefined ||
        serialized.length > MAX_STORAGE_CHARACTERS ||
        !globalThis.localStorage
      ) {
        this.failureValue.set(true);
        return false;
      }
      globalThis.localStorage.setItem(key, serialized);
      return true;
    } catch {
      this.failureValue.set(true);
      return false;
    }
  }

  remove(key: string): void {
    try {
      if (!globalThis.localStorage) {
        this.failureValue.set(true);
        return;
      }
      globalThis.localStorage.removeItem(key);
    } catch {
      this.failureValue.set(true);
    }
  }
}
