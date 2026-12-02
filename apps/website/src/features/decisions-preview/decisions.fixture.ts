import roasChart from './roas-chart.png';

export type DecisionStatus = 'answered' | 'open';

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
}

export const decisions: readonly Decision[] = [
    {
        age: '24m',
        captain: 'Blippy',
        evidence: 'Your five best sellers qualify, and it added 30% last year.',
        id: 'etsy-cyber-specials',
        due: 'tonight',
        options: ['Enroll all five', 'Top two only', 'Skip this year'],
        question: 'Join Etsy Cyber Specials before midnight?',
        source: '#shop',
        reply: "I'll enroll your five best sellers in Cyber Specials and post the shop announcement before the 11:59 PM deadline. I won't change any prices.",
        status: 'open',
    },
    {
        age: '1h',
        captain: 'Blippy',
        crewTask: 'Fix checkout tax rounding',
        evidence: 'Carts over $1,000 rounded tax wrong; PR #482 fixes it and all checks pass.',
        id: 'checkout-tax',
        options: ['Merge it', 'Show me first'],
        question: 'Merge the tax rounding fix?',
        reply: "Merging PR #482 now. I'll watch the first big carts after the deploy and tell you if anything looks off.",
        status: 'open',
    },
    {
        age: '6h',
        captain: 'Blippy',
        evidence: 'Stress relief hoodie views are up 929% on Etsy.',
        id: 'hoodie-variant',
        media: {
            images: [
                { id: 'a', label: 'A', phrase: 'Calm mode' },
                { id: 'b', label: 'B', phrase: 'Deep breath' },
            ],
            kind: 'images',
        },
        options: ['List A', 'List B', 'Neither'],
        question: 'Which hoodie should I list?',
        source: '#shop',
        reply: "Listing Calm mode on Merch and Etsy. I'll reuse the stress relief keywords and send you the links once both are live.",
        status: 'open',
    },
    {
        age: '2h',
        captain: 'Tiny',
        evidence: 'Your 7-day ROAS is 2.6, led by the stress relief hoodie.',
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
