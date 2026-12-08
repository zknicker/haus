'use strict';

function browserUrl(value) {
    if (typeof value !== 'string') {
        throw new Error('Enter an HTTP or HTTPS address.');
    }
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
        throw new Error('Only HTTP and HTTPS pages can open in Haus.');
    }
    return url.href;
}

module.exports = { browserUrl };
