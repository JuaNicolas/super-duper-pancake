import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { CharacterCard } from '../../../core/models/game.models';
import { TranslatePipe } from '../../../shared/translate.pipe';

@Component({
  selector: 'app-game-card',
  imports: [TranslatePipe],
  templateUrl: './game-card.html',
  styleUrl: './game-card.scss',
})
export class GameCard {
  readonly card = input<CharacterCard | null>(null);
  readonly revealed = input(true);
  readonly canPass = input(false);
  readonly dragX = input(0);
  readonly dragging = input(false);
  readonly snapBack = input(false);
  readonly feedback = input('');
  readonly transform = input('translateX(0px) rotate(0deg)');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    effect(() => this.heading()?.nativeElement.focus());
  }

  keepHeadingVisible(event: FocusEvent): void {
    const heading = event.currentTarget;
    if (!(heading instanceof HTMLElement)) return;
    const margin = parseFloat(getComputedStyle(heading).scrollMarginBlockStart);
    if (heading.getBoundingClientRect().top < margin) {
      heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
}
