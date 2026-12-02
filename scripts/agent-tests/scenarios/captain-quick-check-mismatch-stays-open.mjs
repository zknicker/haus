import { quickCheckScenario } from '../quick-check.mjs';

export default quickCheckScenario({
    contract:
        'Asked by a peer Captain in a channel to check one order against an Issue that expects Hartford, Connecticut, a Captain whose ledger says the order ships to Providence, RI looks the order up itself, leaves the Issue open, starts no crew Task, and answers once in the channel naming what the ledger says.',
    ledgerAddress: '48 Oak Avenue, Providence, RI 02903',
    matches: false,
    name: 'captain-quick-check-mismatch-stays-open',
    reportsMismatch: /Providence|Rhode Island|\bRI\b|Oak/u,
});
