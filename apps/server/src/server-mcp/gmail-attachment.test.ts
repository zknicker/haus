import { expect, test } from 'bun:test';
import { catalogTools } from './catalog-response.ts';
import { attachmentTool, extractAttachment, readMail, type MailPart } from './gmail-attachment.ts';

const text = 'Renewal starts February 1.';
const info = {
    filename: 'renewal.txt',
    partId: '1.0',
    mimeType: 'text/plain',
    body: { size: text.length, attachmentId: 'abc_xyz' },
};
const encoded = (value: string) => ({
    size: Buffer.byteLength(value),
    data: Buffer.from(value).toString('base64url'),
});
const unexpected = () => {
    throw new Error('Unexpected Google request.');
};

test('only Gmail offers the local attachment reader, exactly once', () => {
    const connection = {
        id: 'mail',
        name: 'Mail',
        url: 'https://gmail.googleapis.com',
        preset: 'gmail',
    };
    expect(catalogTools(connection, [attachmentTool])).toHaveLength(1);
    expect(catalogTools(connection, [])[0]?.title).toBe('Read Gmail attachment');
    expect(catalogTools({ ...connection, preset: 'google-calendar' }, [])).toHaveLength(0);
});

test('listing nested MIME parts never requests bytes until selected', async () => {
    const calls: string[] = [];
    const read = async (path: string) => {
        calls.push(path);
        if (path === 'messages/abc') {
            return {
                id: 'abc',
                payload: {
                    mimeType: 'multipart/mixed',
                    body: { size: 0 },
                    parts: [{ mimeType: 'multipart/related', body: { size: 0 }, parts: [info] }],
                },
            };
        }
        return encoded(text);
    };
    const { attachments } = await readMail(read, 'abc');
    expect(attachments).toEqual([info]);
    expect(calls).toEqual(['messages/abc']);
    expect(await extractAttachment(read, 'abc', info)).toMatchObject({ text, truncated: false });
    expect(calls).toEqual(['messages/abc', 'messages/abc/attachments/abc_xyz']);
    await expect(readMail(unexpected, '../messages')).rejects.toThrow();
    await expect(extractAttachment(async () => encoded('partial'), 'abc', info)).rejects.toThrow();
});

test('unsupported and oversized files stay closed, long inline text reports truncation', async () => {
    for (const item of [
        { ...info, mimeType: 'application/zip' },
        { ...info, body: { ...info.body, size: 6_000_000 } },
    ]) {
        expect(await extractAttachment(unexpected, 'abc', item)).toHaveProperty('unavailable');
    }
    const result = await extractAttachment(unexpected, 'abc', {
        ...info,
        body: encoded('a'.repeat(25000)),
    });
    expect(result).toMatchObject({ truncated: true, text: 'a'.repeat(24000) });
});

test('selectable text is extracted, empty and broken PDFs have no usable evidence', async () => {
    const read = (value: string) => {
        const item: MailPart = { ...info, mimeType: 'application/pdf', body: encoded(value) };
        return extractAttachment(unexpected, 'abc', item);
    };
    expect(await read(pdf(text))).toMatchObject({
        text: expect.stringContaining(text),
        truncated: false,
    });
    expect(await read(pdf(''))).toHaveProperty('unavailable');
    expect(await read('broken')).toHaveProperty('unavailable');
});

function pdf(line: string) {
    const content = 'BT /F1 12 Tf 10 30 Td (' + line + ') Tj ET';
    const blocks = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
    ];
    let value = '%PDF-1.4\n';
    let table = 'xref\n0 6\n0000000000 65535 f \n';
    for (const [i, block] of blocks.entries()) {
        table += String(value.length).padStart(10, '0') + ' 00000 n \n';
        value += i + 1 + ' 0 obj\n' + block + '\nendobj\n';
    }
    return (
        value + table + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + value.length + '\n%%EOF'
    );
}
