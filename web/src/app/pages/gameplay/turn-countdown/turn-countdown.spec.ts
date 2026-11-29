import { TestBed } from '@angular/core/testing';
import { TurnCountdown } from './turn-countdown';
import { provideTranslations } from '../../../core/i18n/translation.service';

describe('TurnCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [...provideTranslations()] });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('shows each preparation cue and completes once, only after GO finishes', () => {
    const fixture = TestBed.createComponent(TurnCountdown);
    const completed = vi.fn();
    fixture.componentInstance.completed.subscribe(completed);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    for (const step of [3, 2, 1]) {
      expect(element.querySelector('.countdown-value')!.textContent?.trim()).toBe(String(step));
      vi.advanceTimersByTime(999);
      expect(completed).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      fixture.detectChanges();
    }
    expect(element.querySelector('.countdown-value')!.textContent?.trim()).toBe('GO!');
    vi.advanceTimersByTime(299);
    expect(completed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(completed).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(10_000);
    expect(completed).toHaveBeenCalledOnce();
  });

  it.each([1000, 3100])('does not complete after destruction at %i ms', (elapsed) => {
    const fixture = TestBed.createComponent(TurnCountdown);
    const completed = vi.fn();
    fixture.componentInstance.completed.subscribe(completed);
    fixture.detectChanges();
    vi.advanceTimersByTime(elapsed);
    fixture.destroy();
    vi.advanceTimersByTime(10_000);
    expect(completed).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
