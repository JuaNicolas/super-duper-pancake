import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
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
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';
import {
  MAX_PLAYER_COUNT,
  MAX_TEAM_COUNT,
  MIN_PLAYERS_PER_TEAM,
  MIN_TEAM_COUNT,
} from '../../core/game-rules';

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
  private readonly notification = translatedMessage();
  private readonly game = inject(GameService);
  private readonly analytics = inject(AnalyticsConsentService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly playerInput = viewChild<ElementRef<HTMLInputElement>>('playerInput');
  readonly players = signal<Player[]>([]);
  readonly teams = signal<Team[]>([]);
  readonly error = this.failure.text;
  readonly status = this.notification.text;
  readonly teamCounts = Array.from(
    { length: MAX_TEAM_COUNT - MIN_TEAM_COUNT + 1 },
    (_, index) => index + MIN_TEAM_COUNT,
  );
  readonly minimumPlayersPerTeam = MIN_PLAYERS_PER_TEAM;
  readonly maxPlayerCount = MAX_PLAYER_COUNT;
  playerName = '';
  teamCount = 2;
  teamNames = [
    this.translation.translate('teams.sunrise'),
    this.translation.translate('teams.moonlight'),
  ];

  addPlayer(): void {
    const name = this.playerName.trim();
    if (!name || name.length > 60) {
      this.notification.clear();
      this.failure.set('errors.playerName');
      return;
    }
    if (this.players().length >= MAX_PLAYER_COUNT) {
      this.notification.clear();
      this.failure.set('errors.maximumPlayers', { count: MAX_PLAYER_COUNT });
      return;
    }
    this.players.update((players) => [...players, { id: crypto.randomUUID(), name }]);
    this.playerName = '';
    this.teams.set([]);
    this.failure.clear();
    this.notification.set('teams.added', { name });
    this.analytics.track('player_added');
  }

  removePlayer(id: string): void {
    const player = this.players().find((item) => item.id === id);
    this.players.update((players) => players.filter((player) => player.id !== id));
    this.teams.set([]);
    if (player) {
      this.notification.set('teams.removed', { name: player.name });
      this.analytics.track('player_removed');
      this.playerInput()?.nativeElement.focus();
    }
  }

  balance(): void {
    if (this.players().length < this.teamCount * MIN_PLAYERS_PER_TEAM) {
      this.failure.set('errors.minimumPlayers', {
        count: this.teamCount * MIN_PLAYERS_PER_TEAM,
        teams: this.teamCount,
      });
      return;
    }
    this.teams.set(
      this.teamNames.map((name, index) => ({
        id: `team-${index + 1}`,
        name: name.trim() || this.translation.translate('teams.defaultName', { number: index + 1 }),
        players: this.players().filter((_, playerIndex) => playerIndex % this.teamCount === index),
      })),
    );
    this.failure.clear();
    this.notification.set('teams.balanced');
    this.analytics.track('teams_balanced');
  }

  changeTeamCount(count: number): void {
    if (!Number.isInteger(count) || count < MIN_TEAM_COUNT || count > MAX_TEAM_COUNT) return;
    this.teamCount = count;
    this.teamNames = Array.from(
      { length: count },
      (_, index) =>
        this.teamNames[index] ??
        this.translation.translate('teams.defaultName', { number: index + 1 }),
    );
    this.teams.set([]);
    this.failure.clear();
  }

  movePlayer(id: string): void {
    const teams = this.teams();
    const source = teams.findIndex((team) => team.players.some((player) => player.id === id));
    if (source < 0) return;
    const destination = (source + 1) % teams.length;
    const player = teams[source].players.find((player) => player.id === id)!;
    this.teams.set(
      teams.map((team, index) => ({
        ...team,
        players:
          index === source
            ? team.players.filter((p) => p.id !== id)
            : index === destination
              ? [...team.players, player]
              : team.players,
      })),
    );
    this.notification.set('teams.moved', {
      name: player.name,
      team:
        this.teamNames[destination].trim() ||
        this.translation.translate('teams.defaultName', { number: destination + 1 }),
    });
    this.analytics.track('player_moved');
    afterNextRender(
      () => {
        const buttons =
          this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[data-team-player-id]');
        Array.from(buttons)
          .find((button) => button.dataset['teamPlayerId'] === id)
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  continue(): void {
    const teams = this.teams().map((team, index) => ({
      ...team,
      name:
        this.teamNames[index].trim() ||
        this.translation.translate('teams.defaultName', { number: index + 1 }),
    }));
    if (
      teams.length !== this.teamCount ||
      teams.some((team) => team.players.length < MIN_PLAYERS_PER_TEAM)
    ) {
      this.failure.set('errors.minimumPlayers', {
        count: this.teamCount * MIN_PLAYERS_PER_TEAM,
        teams: this.teamCount,
      });
      return;
    }
    if (
      (this.game.invalidSave() || (this.game.state()?.phase !== 'setup' && this.game.state())) &&
      !window.confirm(this.translation.translate('teams.replace'))
    )
      return;
    try {
      if (!this.game.state() || !['setup', 'deck-selection'].includes(this.game.state()!.phase)) {
        this.game.newGame(this.game.invalidSave());
      }
      this.game.setupTeams(teams);
      void this.router.navigate(['/deck-selection']);
    } catch (error) {
      this.failure.fromError(error, 'errors.createTeams');
    }
  }
}
