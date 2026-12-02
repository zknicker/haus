import type { Decision } from './decisions.fixture.ts';

export const shippingDecision: Decision = {
    age: '3h',
    captain: 'Blippy',
    evidence:
        'Holiday volume starts Thursday. USPS is cheapest, UPS is fastest to the West Coast, and FedEx gives the best damage rate on hoodies.',
    id: 'shipping-carrier',
    options: ['USPS Ground Advantage', 'UPS Ground', 'FedEx Home', 'Split by region'],
    question: 'Which carrier should handle holiday orders?',
    reply: "Switching holiday orders to USPS Ground Advantage from Thursday. I'll flag any order over $150 for insurance.",
    source: '#shop',
    status: 'open',
};
