import { Component, input } from '@angular/core';
import { TeamScore } from '../../core/models/game.models';
import { TranslatePipe } from '../translate.pipe';

@Component({
  imports: [TranslatePipe],
  selector: 'app-scoreboard',
  styleUrl: './scoreboard.scss',
  templateUrl: './scoreboard.html',
})
export class Scoreboard {
  readonly scores = input.required<readonly TeamScore[]>();
}
