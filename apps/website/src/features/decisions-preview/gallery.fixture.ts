import type { Decision } from './decisions.fixture.ts';

export const shippingDecision: Decision = {
    age: '3h',
    captain: 'Blippy',
    evidence: 'Holiday volume starts Thursday and USPS is the cheapest.',
    id: 'shipping-carrier',
    options: ['USPS', 'UPS', 'FedEx', 'Split by region'],
    question: 'Which carrier for holiday orders?',
    reply: "Switching holiday orders to USPS from Thursday. I'll flag any order over $150 for insurance.",
    source: '#shop',
    status: 'open',
};
