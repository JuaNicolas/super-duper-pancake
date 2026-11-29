import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TimerService } from './timer.service';
import { provideTranslations } from '../i18n/translation.service';

describe('TimerService', () => {
  let timer: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    TestBed.configureTestingModule({ providers: [...provideTranslations()] });
    timer = TestBed.inject(TimerService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('derives rounded seconds from an absolute deadline and expires once', () => {
    const expired = vi.fn();
    timer.start(Date.now() + 60_000, expired);
    expect(timer.remaining()).toBe(60);
    vi.advanceTimersByTime(1500);
    expect(timer.remaining()).toBe(59);
    vi.setSystemTime(Date.now() + 70_000);
    vi.advanceTimersByTime(100);
    expect(timer.remaining()).toBe(0);
    expect(timer.running()).toBe(false);
    expect(expired).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it.each([-1, 0])('expires immediately when the deadline is %i ms from now', (offset) => {
    const expired = vi.fn();

    timer.start(Date.now() + offset, expired);

    expect(expired).toHaveBeenCalledTimes(1);
    expect(timer.running()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('replaces prior intervals and cleans up on stop and destroy', () => {
    const oldCallback = vi.fn();
    const newCallback = vi.fn();
    timer.start(Date.now() + 1000, oldCallback);
    timer.start(Date.now() + 2000, newCallback);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(2000);
    expect(oldCallback).not.toHaveBeenCalled();
    expect(newCallback).toHaveBeenCalledTimes(1);
    timer.start(Date.now() + 1000, oldCallback);
    timer.stop();
    expect(vi.getTimerCount()).toBe(0);
    timer.start(Date.now() + 1000, oldCallback);
    timer.ngOnDestroy();
    expect(vi.getTimerCount()).toBe(0);
    expect(timer.remaining()).toBe(0);
    expect(timer.running()).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity, -1])(
    'rejects deadline %s without cancelling an already running timer',
    (deadline) => {
      const expired = vi.fn();
      const invalidExpiry = vi.fn();
      timer.start(Date.now() + 1000, expired);

      expect(() => timer.start(deadline, invalidExpiry)).toThrow('Invalid turn deadline.');
      vi.advanceTimersByTime(1000);

      expect(expired).toHaveBeenCalledOnce();
      expect(invalidExpiry).not.toHaveBeenCalled();
      expect(timer.running()).toBe(false);
    },
  );

  it('allows an expiry callback to start a fresh timer without the old timer stopping it', () => {
    const nextExpiry = vi.fn();
    const firstExpiry = vi.fn(() => timer.start(Date.now() + 2000, nextExpiry));
    timer.start(Date.now() + 1000, firstExpiry);

    vi.advanceTimersByTime(1000);

    expect(firstExpiry).toHaveBeenCalledOnce();
    expect(nextExpiry).not.toHaveBeenCalled();
    expect(timer.running()).toBe(true);
    expect(timer.remaining()).toBe(2);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(2000);
    expect(nextExpiry).toHaveBeenCalledOnce();
    expect(timer.running()).toBe(false);
  });

  it('suppresses late expiration when Angular destroys the injector', () => {
    const expired = vi.fn();
    timer.start(Date.now() + 1000, expired);

    TestBed.resetTestingModule();
    vi.advanceTimersByTime(2000);

    expect(expired).not.toHaveBeenCalled();
    expect(timer.running()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
