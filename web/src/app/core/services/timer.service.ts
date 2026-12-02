import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { TranslationService } from '../i18n/translation.service';

@Injectable({ providedIn: 'root' })
export class TimerService implements OnDestroy {
  private readonly translation = inject(TranslationService);
  private readonly remainingValue = signal(0);
  private readonly runningValue = signal(false);
  readonly remaining = this.remainingValue.asReadonly();
  readonly running = this.runningValue.asReadonly();
  private interval: ReturnType<typeof setInterval> | null = null;

  start(deadline: number, onExpired: () => void, onClockRollback?: () => void): void {
    if (!Number.isFinite(deadline) || deadline < 0) throw this.translation.error('errors.deadline');
    this.stop();
    this.runningValue.set(true);
    let lastTime = Date.now();
    const tick = () => {
      const now = Date.now();
      if (now < lastTime && onClockRollback) {
        this.stop();
        onClockRollback();
        return;
      }
      lastTime = now;
      const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
      this.remainingValue.set(seconds);
      if (seconds === 0) {
        this.stop();
        onExpired();
      }
    };
    this.interval = setInterval(tick, 100);
    tick();
  }

  stop(): void {
    if (this.interval !== null) clearInterval(this.interval);
    this.interval = null;
    this.runningValue.set(false);
    this.remainingValue.set(0);
  }

  ngOnDestroy(): void {
    this.stop();
  }
}
