import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { SettingsDialogSubject } from './settings-dialog-subject.tsx';

test('a dialog subject shows its path as a code block with a copy button', () => {
    const html = renderToStaticMarkup(
        <SettingsDialogSubject name="acme/site" path="/Users/ada/.haus/repos/acme/site" />
    );

    expect(html).toContain('>acme/site<');
    expect(html).toContain('code-block--compact');
    expect(html).toContain('aria-label="Copy path"');
    expect(html).toContain('/Users/ada/.haus/repos/acme/site');
});

test('a dialog subject without a path shows only its name', () => {
    const html = renderToStaticMarkup(<SettingsDialogSubject name="acme/site" />);

    expect(html).toContain('>acme/site<');
    expect(html).not.toContain('code-block');
});
