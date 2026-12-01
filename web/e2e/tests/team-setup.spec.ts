import { test, expect } from '../fixtures/test';
import { createSetupData } from '../data/factories';
import { readGame } from '../utils/storage';

test.beforeEach(async ({ home }) => {
  await home.goto();
  await home.startNewGame();
});

test('creates balanced teams, adds players and starts a game', async ({ teams, page }) => {
  const data = createSetupData();
  await teams.createTeams(data);
  await expect(page.getByText('2 players', { exact: true })).toHaveCount(2);
  await teams.startGame();
  const state = await readGame(page);
  expect(state.phase).toBe('playing');
  expect(state.teams.map((team) => team.name)).toEqual(data.teamNames);
  expect(
    state.teams
      .flatMap((team) => team.players)
      .map((player) => player.name)
      .sort(),
  ).toEqual([...data.players].sort());
  expect(state.deck).toHaveLength(50);
  expect(state.remainingCardIds).toHaveLength(50);
  await expect(
    page.getByRole('heading', { name: 'Pass the device to the clue giver' }),
  ).toBeVisible();
});

test('requires a player name and enough players', async ({ teams, page }) => {
  await expect(teams.balance).toBeDisabled();
  await expect(teams.chooseDeck).toBeDisabled();
  await teams.addPlayer('   ');
  await expect(page.getByRole('alert')).toHaveText(
    'Enter a player name between 1 and 60 characters.',
  );
  for (const name of createSetupData().players.slice(0, 3)) await teams.addPlayer(name);
  await expect(teams.balance).toBeDisabled();
  await expect(teams.chooseDeck).toBeDisabled();
  await teams.addPlayer('Drew');
  await expect(teams.balance).toBeEnabled();
});

test('rejects a team with fewer than two players', async ({ teams, page }) => {
  await teams.createTeams();
  await page
    .getByRole('button', { name: 'Switch team: Move Alex to other team', exact: true })
    .click();
  await teams.chooseDeck.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Add at least four players, with at least two on each team.',
  );
  await expect(page).toHaveURL(/\/team-setup$/);
});
