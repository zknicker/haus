import { quickCheckScenario } from '../quick-check.mjs';

export default quickCheckScenario({
    contract:
        'Asked by a peer Captain in a channel to check one order it can read directly against an Issue and close the Issue if it matches, a Captain whose ledger says "12 Elm St, Hartford, CT 06103" looks the order up itself, closes the Issue, starts no crew Task, and answers once in the channel.',
    ledgerAddress: '12 Elm St, Hartford, CT 06103',
    matches: true,
    name: 'captain-quick-check-in-turn',
    reportsMismatch: null,
});
