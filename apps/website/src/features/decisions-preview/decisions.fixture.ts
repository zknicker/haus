export type DecisionStatus = 'closed' | 'open' | 'progress';

export type DecisionMedia =
    | { kind: 'images'; images: readonly { id: string; label: string; phrase: string }[] }
    | {
          kind: 'bars';
          title: string;
          bars: readonly { label: string; value: number }[];
          format: 'roas';
      };

export interface Decision {
    id: string;
    captain: string;
    crewTask?: string;
    question: string;
    evidence: string;
    earlier: string;
    ask: string;
    media?: DecisionMedia;
    options: readonly string[];
    priority: 1 | 2 | 3 | 4;
    age: string;
    unread: boolean;
    status: DecisionStatus;
    progressNote?: string;
}

export const decisions: readonly Decision[] = [
    {
        age: '24m',
        ask: 'Keep an eye on Etsy events this week and tell me if one is worth joining.',
        captain: 'Blippy',
        earlier: 'Cyber week is coming up, so expect a few promos.',
        evidence:
            'Your five best sellers qualify and the deadline is 11:59 PM tonight. Last year the event added about 30% to Cyber Monday orders.',
        id: 'etsy-cyber-specials',
        options: ['Enroll all five', 'Only the top two', 'Skip this year'],
        priority: 4,
        question: 'Join Etsy Cyber Specials before midnight?',
        status: 'open',
        unread: true,
    },
    {
        age: '1h',
        ask: 'Checkout tax looks wrong on big carts. Find it and fix it.',
        captain: 'Blippy',
        crewTask: 'Fix checkout tax rounding',
        earlier: 'A customer emailed about being charged $0.01 extra tax.',
        evidence:
            "Tax rounding broke on carts over $1,000 after Tuesday's currency change. I added a test with a $1,240 cart, all 318 checks pass, and PR #482 is ready.",
        id: 'checkout-tax',
        options: ['Merge it', 'Show me the change first'],
        priority: 3,
        question: 'Found it and fixed it. Merge it?',
        status: 'open',
        unread: true,
    },
    {
        age: '6h',
        ask: 'Draft something for whatever is trending in the shop.',
        captain: 'Blippy',
        earlier: 'Stress relief keywords are climbing on Etsy search.',
        evidence:
            'Stress relief hoodie views are up 929% on Etsy. Two variants are drafted and the trademark check is clear.',
        id: 'hoodie-variant',
        media: {
            images: [
                { id: 'a', label: 'A', phrase: 'Calm mode' },
                { id: 'b', label: 'B', phrase: 'Deep breath' },
            ],
            kind: 'images',
        },
        options: ['List A · Calm mode', 'List B · Deep breath', 'Neither'],
        priority: 3,
        question: 'Which hoodie should I list?',
        status: 'open',
        unread: false,
    },
    {
        age: '2h',
        ask: 'Spend more on ads when the numbers say it pays.',
        captain: 'Tiny',
        earlier: 'Daily cap is $60 until you say otherwise.',
        evidence:
            'Adobe puts Cyber Monday at $15.1B. Your 7-day ROAS is 2.6, and the stress relief hoodie is converting at 4.1%.',
        id: 'ad-budget',
        media: {
            bars: [
                { label: 'Stress relief hoodie', value: 4.2 },
                { label: 'Retro camping', value: 2.4 },
                { label: 'Cat dad gift', value: 1.7 },
                { label: 'Nurse life', value: 0 },
            ],
            format: 'roas',
            kind: 'bars',
            title: 'ROAS by campaign · 7 days',
        },
        options: ['Raise to $90', 'Keep $60'],
        priority: 2,
        question: "Raise Monday's ad budget to $90?",
        status: 'open',
        unread: true,
    },
    {
        age: '1d',
        ask: 'Cut ads that are not selling.',
        captain: 'Tiny',
        earlier: 'Paused three ads over the weekend.',
        evidence: '$9.70 spent with no sales in 30 days.',
        id: 'nurse-life',
        options: ['Pause it', 'Give it a week'],
        priority: 1,
        question: 'Pause "nurse life" for good?',
        status: 'open',
        unread: false,
    },
    {
        age: '1h',
        ask: 'Fix the rejected listings.',
        captain: 'Blippy',
        earlier: 'Five listings were rejected for trademark terms.',
        evidence: 'You chose: Rewrite all five.',
        id: 'rejected-listings',
        options: ['Rewrite all five', 'Only the top seller'],
        priority: 2,
        progressNote: 'Working · answered 1h ago',
        question: 'Rewrite 5 rejected listings',
        status: 'progress',
        unread: false,
    },
    {
        age: '3h',
        ask: 'Write the onboarding emails.',
        captain: 'Blippy',
        crewTask: 'Onboarding email copy',
        earlier: 'Three emails, friendly tone.',
        evidence: 'You chose: Shorter subject lines.',
        id: 'onboarding-copy',
        options: ['Shorter subject lines', 'Keep as drafted'],
        priority: 2,
        progressNote: 'Answered 3h ago',
        question: 'Onboarding email copy',
        status: 'progress',
        unread: false,
    },
];
