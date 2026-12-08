'use strict';

const providerAppDeeplinks = [
    { host: 'anysphere.cursor-deeplink', pathname: '/background-agent', protocol: 'cursor:' },
];

function isProviderAppDeeplink(value) {
    if (typeof value !== 'string') {
        return false;
    }
    let url;
    try {
        url = new URL(value);
    } catch {
        return false;
    }
    return providerAppDeeplinks.some(
        (allowed) =>
            url.protocol === allowed.protocol &&
            url.host === allowed.host &&
            url.pathname === allowed.pathname &&
            url.username === '' &&
            url.password === '' &&
            url.port === ''
    );
}

module.exports = { isProviderAppDeeplink };
