import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Team } from '../../core/models/game.models';
import { TranslatePipe } from '../translate.pipe';

@Component({
  selector: 'app-team-selector',
  imports: [MatButtonModule, TranslatePipe],
  styleUrl: './team-selector.scss',
  template: `
    <section class="grid team-grid">
      @for (team of teams(); track team.id; let i = $index) {
        <div class="panel">
          <h2>{{ names()[i] || team.name }}</h2>
          <p>{{ 'teams.players' | translate: { count: team.players.length } }}</p>
          <ul class="player-list">
            @for (player of team.players; track player.id) {
              <li>
                {{ player.name }}
                <button
                  mat-button
                  (click)="playerMoved.emit(player.id)"
                  [attr.aria-label]="'teams.moveLabel' | translate: { name: player.name }"
                  [attr.data-team-player-id]="player.id"
                >
                  {{ 'teams.move' | translate }}
                </button>
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class TeamSelector {
  readonly teams = input.required<readonly Team[]>();
  readonly names = input<readonly string[]>([]);
  readonly playerMoved = output<string>();
}
