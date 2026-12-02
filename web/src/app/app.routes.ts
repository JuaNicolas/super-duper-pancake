import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { GameService } from './core/services/game.service';
import { GameState } from './core/models/game.models';
import { gamePath } from './core/game-path';

const inPhase =
  (phase: GameState['phase']): CanActivateFn =>
  () => {
    const game = inject(GameService);
    const router = inject(Router);
    const check = () => {
      if (game.access() === 'unavailable') return false;
      const state = game.state();
      return state?.phase === phase || router.createUrlTree([gamePath(state?.phase)]);
    };
    return game.access() === 'waiting' ? game.waitForAccess().then(check) : check();
  };

export const routes: Routes = [
  {
    path: '',
    title: 'routes.home',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'team-setup',
    title: 'routes.teams',
    loadComponent: () => import('./pages/team-setup/team-setup').then((m) => m.TeamSetup),
  },
  {
    path: 'deck-selection',
    title: 'routes.selection',
    canActivate: [inPhase('deck-selection')],
    loadComponent: () =>
      import('./pages/deck-selection/deck-selection').then((m) => m.DeckSelection),
  },
  {
    path: 'decks',
    title: 'routes.decks',
    loadComponent: () =>
      import('./pages/deck-management/deck-management').then((m) => m.DeckManagement),
  },
  {
    path: 'gameplay',
    title: 'routes.gameplay',
    canActivate: [inPhase('playing')],
    loadComponent: () => import('./pages/gameplay/gameplay').then((m) => m.Gameplay),
  },
  {
    path: 'round-summary',
    title: 'routes.summary',
    canActivate: [inPhase('round-summary')],
    loadComponent: () => import('./pages/round-summary/round-summary').then((m) => m.RoundSummary),
  },
  {
    path: 'final-results',
    title: 'routes.results',
    canActivate: [inPhase('finished')],
    loadComponent: () => import('./pages/final-results/final-results').then((m) => m.FinalResults),
  },
  {
    path: 'rules',
    title: 'routes.rules',
    loadComponent: () => import('./pages/rules/rules').then((m) => m.Rules),
  },
  {
    path: 'settings',
    title: 'routes.settings',
    loadComponent: () => import('./pages/settings/settings').then((m) => m.Settings),
  },
  { path: '**', redirectTo: '' },
];
