import { expect, test } from 'bun:test';
import {
    formatModelOptionLabel,
    getModelIdentityConfig,
    getModelIdentityConfigFromRef,
    getModelProviderConfig,
    getModelProviderConfigFromAccessId,
} from './model-provider-config.ts';

const identity = (provider: string) => {
    const config = getModelProviderConfig(provider);
    return { configName: config.configName, displayName: config.displayName };
};

test('runtime provider variants and display names resolve to one provider', () => {
    expect(identity('xai-grok-oauth')).toEqual({ configName: 'xai', displayName: 'xAI' });
    expect(identity('qwen-oauth-portal')).toEqual({ configName: 'qwen', displayName: 'Qwen' });
    expect(identity('Azure Foundry')).toEqual({
        configName: 'azure-foundry',
        displayName: 'Azure Foundry',
    });
    expect(identity('Claude Code Oauth')).toEqual({
        configName: 'claude-code-oauth',
        displayName: 'Claude Code OAuth',
    });
});

test('vendors that share a brand mark keep their own labels and access ids', () => {
    expect(
        ['anthropic', 'claude', 'claude-code-oauth'].map((provider) => {
            const { accessId, displayName, logo } = getModelProviderConfig(provider);
            return { accessId, displayName, logo: logo?.light };
        })
    ).toEqual([
        {
            accessId: 'anthropic',
            displayName: 'Anthropic',
            logo: 'https://svgl.app/library/anthropic_black.svg',
        },
        {
            accessId: 'claude',
            displayName: 'Claude Code',
            logo: 'https://svgl.app/library/anthropic_black.svg',
        },
        {
            accessId: null,
            displayName: 'Claude Code OAuth',
            logo: 'https://svgl.app/library/anthropic_black.svg',
        },
    ]);
});

test('an unknown provider falls back to a title-cased name and no access id', () => {
    expect(getModelProviderConfig('local-test-provider')).toMatchObject({
        accessId: null,
        configName: 'local-test-provider',
        displayName: 'Local Test Provider',
    });
});

test('access ids resolve back to the same provider branding', () => {
    expect(getModelProviderConfigFromAccessId('codex')).toBe(
        getModelProviderConfig('openai-codex')
    );
});

test('model labels never repeat the provider label and fall back to the model id', () => {
    expect(
        getModelIdentityConfig({
            fallbackName: 'Codex',
            modelId: 'gpt-5.4',
            providerId: 'openai-codex',
        })
    ).toMatchObject({ displayName: 'gpt-5.4', ref: 'openai-codex/gpt-5.4' });
    expect(
        getModelIdentityConfigFromRef('openrouter/moonshotai/kimi-k2.5', 'MoonshotAI: Kimi K2.5')
    ).toMatchObject({
        displayName: 'MoonshotAI: Kimi K2.5',
        ref: 'openrouter/moonshotai/kimi-k2.5',
    });
    expect(formatModelOptionLabel({ modelId: 'gpt-5.4-mini', providerId: 'openai-codex' })).toBe(
        'gpt-5.4-mini'
    );
});
