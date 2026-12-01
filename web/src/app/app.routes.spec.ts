import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { GameService } from './core/services/game.service';
import { routes } from './app.routes';
import { gamePath } from './core/game-path';

describe('Game navigation', () => {
  it('maps saved phases to resumable pages', () => {
    expect(gamePath(undefined)).toBe('/team-setup');
    expect(gamePath('deck-selection')).toBe('/deck-selection');
    expect(gamePath('playing')).toBe('/gameplay');
    expect(gamePath('round-summary')).toBe('/round-summary');
    expect(gamePath('finished')).toBe('/final-results');
  });

  it.each([
    { path: 'deck-selection', phase: 'deck-selection' },
    { path: 'gameplay', phase: 'playing' },
    { path: 'round-summary', phase: 'round-summary' },
    { path: 'final-results', phase: 'finished' },
  ])('guards $path against missing or incompatible progress', ({ path, phase }) => {
    const state = vi.fn().mockReturnValue(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: GameService, useValue: { state, access: () => 'ready' } },
      ],
    });
    const guard = routes.find((route) => route.path === path)!.canActivate![0] as CanActivateFn;
    const check = () =>
      TestBed.runInInjectionContext(() =>
        guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
      );
    const router = TestBed.inject(Router);
    expect(router.serializeUrl(check() as ReturnType<Router['createUrlTree']>)).toBe('/team-setup');
    const incompatible = phase === 'playing' ? 'finished' : 'playing';
    state.mockReturnValue({ phase: incompatible });
    expect(router.serializeUrl(check() as ReturnType<Router['createUrlTree']>)).toBe(
      gamePath(incompatible),
    );
    state.mockReturnValue({ phase });
    expect(check()).toBe(true);
  });
});
