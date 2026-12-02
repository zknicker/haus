import roasChart from './roas-chart.png';

export type DecisionStatus = 'answered' | 'open' | 'skipped' | 'snoozed';

export type DecisionMedia =
    | { kind: 'images'; images: readonly { id: string; label: string; phrase: string }[] }
    | { kind: 'chart'; alt: string; src: string; title: string };

export interface Decision {
    id: string;
    captain: string;
    crewTask?: string;
    source?: string;
    question: string;
    evidence: string;
    media?: DecisionMedia;
    options: readonly string[];
    reply: string;
    age: string;
    due?: 'past' | 'tonight';
    status: DecisionStatus;
    answer?: string;
    skipReason?: string;
}

export const decisions: readonly Decision[] = [
    {
        age: '24m',
        captain: 'Blippy',
        evidence:
            'Your five best sellers qualify and the deadline is 11:59 PM tonight. Last year the event added about 30% to Cyber Monday orders.',
        id: 'etsy-cyber-specials',
        due: 'tonight',
        options: ['Enroll all five', 'Only the top two', 'Skip this year'],
        question: 'Join Etsy Cyber Specials before midnight?',
        source: '#shop',
        reply: "I'll enroll your five best sellers in Cyber Specials and post the shop announcement before the 11:59 PM deadline. I won't change any prices.",
        status: 'open',
    },
    {
        age: '1h',
        captain: 'Blippy',
        crewTask: 'Fix checkout tax rounding',
        evidence:
            "Tax rounding broke on carts over $1,000 after Tuesday's currency change. I added a test with a $1,240 cart, all 318 checks pass, and PR #482 is ready.",
        id: 'checkout-tax',
        options: ['Merge it', 'Show me the change first'],
        question: 'Found it and fixed it. Merge it?',
        reply: "Merging PR #482 now. I'll watch the first big carts after the deploy and tell you if anything looks off.",
        status: 'open',
    },
    {
        age: '6h',
        captain: 'Blippy',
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
        question: 'Which hoodie should I list?',
        source: '#shop',
        reply: "Listing Calm mode on Merch and Etsy. I'll reuse the stress relief keywords and send you the links once both are live.",
        status: 'open',
    },
    {
        age: '2h',
        captain: 'Tiny',
        evidence:
            'Adobe puts Cyber Monday at $15.1B. Your 7-day ROAS is 2.6, and the stress relief hoodie is converting at 4.1%.',
        id: 'ad-budget',
        media: {
            alt: 'ROAS by campaign over 7 days: stress relief hoodie 4.2, retro camping 2.4, cat dad gift 1.7, nurse life 0',
            kind: 'chart',
            src: roasChart,
            title: 'ROAS by campaign · 7 days',
        },
        options: ['Raise to $90', 'Keep $60'],
        question: "Raise Monday's ad budget to $90?",
        reply: "Raising Monday's cap to $90 and putting the extra behind the stress relief hoodie. I'll pull back if ROAS drops under 2.",
        source: "Tiny's chat",
        status: 'open',
    },
    {
        age: '1d',
        captain: 'Tiny',
        due: 'past',
        evidence: '$9.70 spent with no sales in 30 days.',
        id: 'nurse-life',
        source: '#ads',
        options: ['Pause it', 'Give it a week'],
        question: 'Pause "nurse life" for good?',
        reply: "Pausing nurse life for good. I'll move its $3 a day to the campaigns that are selling.",
        status: 'open',
    },
];
