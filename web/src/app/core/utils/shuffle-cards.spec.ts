import { vi } from 'vitest';
import { shuffleCards } from './shuffle-cards';

describe('shuffleCards', () => {
  afterEach(() => vi.restoreAllMocks());

  it('uses Fisher-Yates swaps with a shrinking inclusive range', () => {
    const random = vi
      .spyOn(Math, 'random')
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.99);
    expect(shuffleCards(['a', 'b', 'c', 'd'])).toEqual(['d', 'b', 'a', 'c']);
    expect(random).toHaveBeenCalledTimes(3);
  });

  it('preserves every card and does not mutate the input', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const cards = Object.freeze([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    const shuffled = shuffleCards(cards);
    expect(shuffled).toEqual([cards[1], cards[2], cards[0]]);
    expect(new Set(shuffled)).toEqual(new Set(cards));
    expect(cards.map((card) => card.id)).toEqual(['a', 'b', 'c']);
  });

  it('handles empty and single-card decks without random draws', () => {
    const random = vi.spyOn(Math, 'random');
    expect(shuffleCards([])).toEqual([]);
    expect(shuffleCards(['only'])).toEqual(['only']);
    expect(random).not.toHaveBeenCalled();
  });
});
