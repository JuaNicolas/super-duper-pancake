import { Injectable } from '@angular/core';
import Clarity from '@microsoft/clarity';

type ConsentOptions = NonNullable<Parameters<typeof Clarity.consentV2>[0]>;

@Injectable({ providedIn: 'root' })
export class ClarityService {
  private projectId: string | null = null;

  init(projectId: string): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;

    const id = projectId.trim();
    if (!id) throw new Error('A Clarity project ID is required.');
    if (this.projectId === id) return true;
    if (this.projectId) throw new Error('Clarity is already initialized with another project ID.');

    const existingScript = document.getElementById('clarity-script');
    if (
      existingScript &&
      existingScript.getAttribute('src') !== `https://www.clarity.ms/tag/${id}?ref=npm`
    ) {
      throw new Error('Clarity is already initialized with another project ID.');
    }

    Clarity.init(id);
    if (
      !('clarity' in window) ||
      typeof window.clarity !== 'function' ||
      !document.getElementById('clarity-script')
    ) {
      throw new Error('Clarity could not be initialized.');
    }

    this.projectId = id;
    return true;
  }

  setTag(key: string, value: string | string[]): void {
    if (this.canCall()) Clarity.setTag(key, value);
  }

  identify(
    customId: string,
    customSessionId?: string,
    customPageId?: string,
    friendlyName?: string,
  ): void {
    if (this.canCall()) Clarity.identify(customId, customSessionId, customPageId, friendlyName);
  }

  event(eventName: string): void {
    if (this.canCall()) Clarity.event(eventName);
  }

  consent(consent: boolean): void {
    if (this.canCall()) Clarity.consent(consent);
  }

  consentV2(options: ConsentOptions): void {
    if (this.canCall()) Clarity.consentV2(options);
  }

  upgrade(reason: string): void {
    if (this.canCall()) Clarity.upgrade(reason);
  }

  private canCall(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (!this.projectId) throw new Error('Initialize Clarity before calling its API.');
    return true;
  }
}
