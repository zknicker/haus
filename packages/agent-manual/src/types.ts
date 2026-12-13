export type ManualTopicKind = 'index' | 'overview' | 'recipe-index' | 'recipe';

export type ManualRecipeClass = 'archetype' | 'decision' | 'pattern' | 'playbook' | 'technique';
export type ManualDeliveryTier = 'seeded' | 'query';

interface ManualTopicBase {
    aliases?: readonly string[];
    body: string;
    id: string;
    kind: ManualTopicKind;
    related: string[];
    summary: string;
    title: string;
}

export interface ManualNavigationTopic extends ManualTopicBase {
    kind: 'index' | 'overview' | 'recipe-index';
}

export interface ManualRecipeTopic extends ManualTopicBase {
    class: ManualRecipeClass;
    evidence: 'verified';
    industries: string[];
    kind: 'recipe';
    prereqs: string[];
    tier: ManualDeliveryTier;
    triggers: string[];
}

export type ManualTopic = ManualNavigationTopic | ManualRecipeTopic;
