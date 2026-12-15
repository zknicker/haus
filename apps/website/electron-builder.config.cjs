'use strict';

const { existsSync } = require('node:fs');
const path = require('node:path');
const { assetCatalogPath, macAppIconConfiguration } = require('./electron/mac-app-icon-config.cjs');
const { desktopRuntimeDependencies } = require('./electron/runtime-dependencies.cjs');

const releaseBaseUrl = process.env.HAUS_RELEASE_BASE_URL?.replace(/\/+$/u, '');
const macAppIcon = macAppIconConfiguration(existsSync(path.join(__dirname, assetCatalogPath)));

module.exports = {
    appId: 'chat.haus.desktop',
    productName: 'Haus',
    protocols: [
        {
            name: 'Haus',
            schemes: ['haus'],
        },
    ],
    directories: {
        output: 'electron-dist',
    },
    files: [
        'electron/app-menu.cjs',
        'electron/browser-workspace.cjs',
        'electron/browser-capture.cjs',
        'electron/browser-favicon.cjs',
        'electron/browser-menu-items.cjs',
        'electron/browser-page-actions.cjs',
        'electron/browser-page-links.cjs',
        'electron/browser-page-menu.cjs',
        'electron/browser-shortcuts.cjs',
        'electron/browser-tab-state.cjs',
        'electron/browser-url.cjs',
        'electron/browser-workspace-ipc.cjs',
        'electron/browser-workspace-layout.cjs',
        'electron/browser-workspace-view.cjs',
        'electron/browser-window-actions.cjs',
        'electron/native-auth.cjs',
        'electron/native-auth-client.cjs',
        'electron/native-auth-flow.cjs',
        'electron/native-auth-manager.cjs',
        'electron/native-auth-store.cjs',
        'electron/native-loopback-callback.cjs',
        'electron/native-oauth.cjs',
        'electron/desktop-bridge.cjs',
        'electron/desktop-shell-ipc.cjs',
        'electron/desktop-updater.cjs',
        'electron/edit-context-menu.cjs',
        'electron/dock-app-icon.cjs',
        'electron/dev-ports.cjs',
        'electron/external-link-handlers.cjs',
        'electron/main.cjs',
        'electron/onepassword.cjs',
        'electron/onepassword-cli.cjs',
        'electron/preload.cjs',
        'electron/repo-folder-ipc.cjs',
        'electron/skool-login.cjs',
        'electron/provider-app-deeplinks.cjs',
        'electron/query-cache-handoff.cjs',
        'electron/tab-drag-geometry.cjs',
        'electron/tab-drag-ipc.cjs',
        'electron/tab-drag-reports.cjs',
        'electron/tab-drag-session.cjs',
        'electron/trusted-renderer.cjs',
        'electron/window-ipc.cjs',
        'electron/permission-guide.cjs',
        'electron/permission-guide.html',
        'public/haus-app-icon.png',
        'electron/permission-guide-preload.cjs',
        'electron/window-lifecycle.cjs',
        'electron/window-routing.cjs',
        'electron/window-signals.cjs',
        'electron/window-stack.cjs',
        'electron/window-state.cjs',
        'package.json',
        '!node_modules/**',
        `node_modules/{${desktopRuntimeDependencies.join(',')}}/**`,
    ],
    extraResources: macAppIcon.extraResources,
    mac: {
        // oxlint-disable-next-line no-template-curly-in-string -- electron-builder artifact macros are literal strings.
        artifactName: '${productName}_${version}_${arch}.${ext}',
        category: 'public.app-category.productivity',
        darkModeSupport: true,
        entitlements: 'electron/Entitlements.plist',
        entitlementsInherit: 'electron/Entitlements.plist',
        extendInfo: macAppIcon.extendInfo,
        gatekeeperAssess: false,
        hardenedRuntime: true,
        icon: 'electron/icons/AppIcon.icns',
        notarize: process.env.HAUS_ELECTRON_NOTARIZE !== '0',
        target: ['dmg', 'zip'],
    },
    publish: releaseBaseUrl
        ? [
              {
                  provider: 'generic',
                  url: releaseBaseUrl,
              },
          ]
        : null,
};
