import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProfileFact, ProfileFacts } from './profile-facts.tsx';

test('facts render as one description list, each label before its value', () => {
    const markup = renderToStaticMarkup(
        <ProfileFacts>
            <ProfileFact label="Version" value="v3.1.2" />
            <ProfileFact label="Added" value="Sep 1, 2026" />
        </ProfileFacts>
    );

    expect(markup.match(/<\/?(dl|dt|dd)|Version|v3\.1\.2|Added|Sep 1, 2026/gu)).toEqual([
        '<dl',
        '<dt',
        'Version',
        '</dt',
        '<dd',
        'v3.1.2',
        '</dd',
        '<dt',
        'Added',
        '</dt',
        '<dd',
        'Sep 1, 2026',
        '</dd',
        '</dl',
    ]);
});
