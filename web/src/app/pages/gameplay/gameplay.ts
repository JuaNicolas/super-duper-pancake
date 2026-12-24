import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { GameService } from '../../core/services/game.service';
import { TimerService } from '../../core/services/timer.service';
import { TurnSoundService } from '../../core/services/turn-sound.service';
import { Scoreboard } from '../../shared/scoreboard/scoreboard';
import { gamePath } from '../../core/game-path';
import { GAME_CARD_COUNT, ROUNDS, ROUND_RULES, TURN_DURATION_SECONDS } from '../../core/game-rules';
import { TurnCountdown } from './turn-countdown/turn-countdown';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';
import { TurnTimer } from './turn-timer/turn-timer';
import { GameCard } from './game-card/game-card';
import { TurnConfirmation } from './turn-confirmation/turn-confirmation';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

@Component({
  imports: [
    RouterLink,
    TurnCountdown,
    MatButtonModule,
    TurnTimer,
    GameCard,
    TurnConfirmation,
    Scoreboard,
    TranslatePipe,
  ],
  selector: 'app-gameplay',
  styleUrl: './gameplay.scss',
  templateUrl: './gameplay.html',
})
export class Gameplay {
  private readonly translation = inject(TranslationService);
  readonly game = inject(GameService);
  readonly timer = inject(TimerService);
  readonly turnSound = inject(TurnSoundService);
  private readonly analytics = inject(AnalyticsConsentService);
  private readonly router = inject(Router);
  readonly preparing = signal(false);
  readonly cardCount = GAME_CARD_COUNT;
  readonly roundCount = ROUNDS.length;
  readonly roundRules = ROUND_RULES;
  readonly turnDurationSeconds = TURN_DURATION_SECONDS;
  private swipe: { x: number; y: number; id: number; turnId: string; cardId: string } | null = null;
  readonly dragX = signal(0);
  readonly dragging = signal(false);
  readonly snapBack = signal(false);
  readonly swipeFeedback = computed(() => {
    const x = this.dragX();
    if (Math.abs(x) < 12) return '';
    if (x < 0 && !this.game.canPass()) return this.translation.translate('game.passingUnavailable');
    const action = this.translation.translate(x > 0 ? 'game.correct' : 'game.pass');
    return this.translation.translate(Math.abs(x) >= 70 ? 'game.release' : 'game.swipe', {
      action,
    });
  });
  readonly cardTransform = computed(() => {
    const x = Math.max(-150, Math.min(150, this.dragX()));
    return `translateX(${x}px) rotate(${x / 20}deg)`;
  });

  constructor() {
    effect(() => {
      const phase = this.game.state()?.phase;
      if (phase && phase !== 'playing') {
        this.preparing.set(false);
        void this.router.navigate([gamePath(phase)]);
      }
    });
  }

  startTurn(): void {
    if (this.preparing() || this.game.state()?.turn) return;
    this.turnSound.enable();
    this.cancelSwipe();
    this.preparing.set(true);
  }

  completeCountdown(): void {
    this.game.startTurn();
    this.preparing.set(false);
  }

  enableSound(): void {
    this.turnSound.enable();
    this.analytics.track('sound_enable_requested');
  }

  startSwipe(event: TouchEvent): void {
    const state = this.game.state();
    if (
      this.preparing() ||
      event.touches.length !== 1 ||
      !state?.turn ||
      !state.currentCardId ||
      !this.timer.running()
    ) {
      this.cancelSwipe();
      return;
    }
    this.dragX.set(0);
    this.dragging.set(true);
    this.snapBack.set(false);
    const touch = event.touches[0];
    this.swipe = {
      x: touch.clientX,
      y: touch.clientY,
      id: touch.identifier,
      turnId: state.turn.id,
      cardId: state.currentCardId,
    };
  }

  moveSwipe(event: TouchEvent): void {
    const swipe = this.swipe;
    const state = this.game.state();
    if (
      this.preparing() ||
      !swipe ||
      event.touches.length !== 1 ||
      !this.timer.running() ||
      state?.turn?.id !== swipe.turnId ||
      state.currentCardId !== swipe.cardId
    ) {
      this.cancelSwipe();
      return;
    }
    const touch = event.touches[0];
    if (touch.identifier !== swipe.id) {
      this.cancelSwipe();
      return;
    }
    const dx = touch.clientX - swipe.x;
    const dy = touch.clientY - swipe.y;
    this.dragX.set(Math.abs(dx) > Math.abs(dy) ? dx : 0);
  }

  endSwipe(event: TouchEvent): void {
    const swipe = this.swipe;
    this.swipe = null;
    const state = this.game.state();
    if (
      this.preparing() ||
      !swipe ||
      event.touches.length !== 0 ||
      !this.timer.running() ||
      state?.turn?.id !== swipe.turnId ||
      state.currentCardId !== swipe.cardId
    ) {
      this.resetDrag(true);
      return;
    }
    const touch = Array.from(event.changedTouches).find((item) => item.identifier === swipe.id);
    if (!touch) {
      this.resetDrag(true);
      return;
    }
    const dx = touch.clientX - swipe.x;
    const dy = touch.clientY - swipe.y;
    const accepted =
      Math.abs(dx) >= 70 && Math.abs(dx) > Math.abs(dy) && (dx > 0 || this.game.canPass());
    this.resetDrag(!accepted);
    if (accepted) {
      if (dx > 0) this.game.correct();
      else this.game.pass();
    }
  }

  cancelSwipe(): void {
    this.swipe = null;
    this.resetDrag(true);
  }

  private resetDrag(snapBack: boolean): void {
    this.snapBack.set(snapBack);
    this.dragging.set(false);
    this.dragX.set(0);
  }
}
