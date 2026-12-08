import { expect, test } from 'bun:test';
import { getEntityInitials } from '../../components/ui/entity-avatar.tsx';

test('agents and people share one initials rule, and an unnamed actor still gets a mark', () => {
    expect(
        ['Scout', 'Zach Knickerbocker', '  ada  byron  lovelace ', '', '   '].map(getEntityInitials)
    ).toEqual(['SC', 'ZK', 'AL', '?', '?']);
});
