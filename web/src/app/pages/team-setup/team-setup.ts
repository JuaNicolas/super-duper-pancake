import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { GameService } from '../../core/services/game.service';
import { Player, Team } from '../../core/models/game.models';
import { translatedMessage, TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';
import { TeamSelector } from '../../shared/team-selector/team-selector';

@Component({
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
    TeamSelector,
  ],
  selector: 'app-team-setup',
  styleUrl: './team-setup.scss',
  templateUrl: './team-setup.html',
})
export class TeamSetup {
  private readonly translation = inject(TranslationService);
  private readonly failure = translatedMessage();
  private readonly game = inject(GameService);
  private readonly router = inject(Router);
  readonly players = signal<Player[]>([]);
  readonly teams = signal<Team[]>([]);
  readonly error = this.failure.text;
  playerName = '';
  teamNames = [
    this.translation.translate('teams.sunrise'),
    this.translation.translate('teams.moonlight'),
  ];

  addPlayer(): void {
    const name = this.playerName.trim();
    if (!name || name.length > 60) {
      this.failure.set('errors.playerName');
      return;
    }
    this.players.update((players) => [...players, { id: crypto.randomUUID(), name }]);
    this.playerName = '';
    this.teams.set([]);
    this.failure.clear();
  }

  removePlayer(id: string): void {
    this.players.update((players) => players.filter((player) => player.id !== id));
    this.teams.set([]);
  }

  balance(): void {
    this.teams.set(
      this.teamNames.map((name, index) => ({
        id: `team-${index + 1}`,
        name: name.trim() || this.translation.translate('teams.defaultName', { number: index + 1 }),
        players: this.players().filter((_, playerIndex) => playerIndex % 2 === index),
      })),
    );
  }

  movePlayer(id: string): void {
    const teams = this.teams();
    const source = teams.findIndex((team) => team.players.some((player) => player.id === id));
    if (source < 0) return;
    const player = teams[source].players.find((player) => player.id === id)!;
    this.teams.set(
      teams.map((team, index) => ({
        ...team,
        players:
          index === source ? team.players.filter((p) => p.id !== id) : [...team.players, player],
      })),
    );
  }

  continue(): void {
    const teams = this.teams().map((team, index) => ({
      ...team,
      name:
        this.teamNames[index].trim() ||
        this.translation.translate('teams.defaultName', { number: index + 1 }),
    }));
    if (teams.length !== 2 || teams.some((team) => team.players.length < 2)) {
      this.failure.set('errors.minimumPlayers');
      return;
    }
    if (Math.abs(teams[0].players.length - teams[1].players.length) > 1) {
      this.failure.set('errors.balance');
      return;
    }
    if (
      this.game.state()?.phase !== 'setup' &&
      this.game.state() &&
      !window.confirm(this.translation.translate('teams.replace'))
    )
      return;
    try {
      if (!this.game.state() || !['setup', 'deck-selection'].includes(this.game.state()!.phase)) {
        this.game.newGame();
      }
      this.game.setupTeams(teams);
      void this.router.navigate(['/deck-selection']);
    } catch (error) {
      this.failure.fromError(error, 'errors.createTeams');
    }
  }
}
