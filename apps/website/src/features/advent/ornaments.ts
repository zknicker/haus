import { type AdventFact, adventFacts } from '@haus/api';
import baublePurpleSource from './assets/ornament-bauble-purple.png';
import baubleSnowflakeSource from './assets/ornament-bauble-snowflake.png';
import baubleStripedSource from './assets/ornament-bauble-striped.png';
import baubleSource from './assets/ornament-bauble.png';
import bellSource from './assets/ornament-bell.png';
import bowSource from './assets/ornament-bow.png';
import candyCaneSource from './assets/ornament-candy-cane.png';
import drumSource from './assets/ornament-drum.png';
import gingerbreadHouseSource from './assets/ornament-gingerbread-house.png';
import gingerbreadSource from './assets/ornament-gingerbread.png';
import icicleSource from './assets/ornament-icicle.png';
import lanternSource from './assets/ornament-lantern.png';
import mittenSource from './assets/ornament-mitten.png';
import peppermintSource from './assets/ornament-peppermint.png';
import pineconeSource from './assets/ornament-pinecone.png';
import presentGreenSource from './assets/ornament-present-green.png';
import presentRedSource from './assets/ornament-present-red.png';
import puddingSource from './assets/ornament-pudding.png';
import snowflakeSource from './assets/ornament-snowflake.png';
import snowmanSource from './assets/ornament-snowman.png';
import starSource from './assets/ornament-star.png';
import stockingSource from './assets/ornament-stocking.png';
import treeSource from './assets/ornament-tree.png';
import wreathSource from './assets/ornament-wreath.png';

export type Ornament = keyof typeof ornamentArt;

export const ornamentArt = {
    bauble: baubleSource,
    'bauble-purple': baublePurpleSource,
    'bauble-snowflake': baubleSnowflakeSource,
    'bauble-striped': baubleStripedSource,
    bell: bellSource,
    bow: bowSource,
    'candy-cane': candyCaneSource,
    drum: drumSource,
    gingerbread: gingerbreadSource,
    'gingerbread-house': gingerbreadHouseSource,
    icicle: icicleSource,
    lantern: lanternSource,
    mitten: mittenSource,
    peppermint: peppermintSource,
    pinecone: pineconeSource,
    'present-green': presentGreenSource,
    'present-red': presentRedSource,
    pudding: puddingSource,
    snowflake: snowflakeSource,
    snowman: snowmanSource,
    star: starSource,
    stocking: stockingSource,
    tree: treeSource,
    wreath: wreathSource,
} as const satisfies Record<string, string>;

export const factOrnament: Readonly<Record<AdventFact, Ornament>> = {
    'messages-sent': 'stocking',
    'loudest-channel': 'drum',
    'busiest-hour': 'bell',
    'full-house': 'gingerbread-house',
    'early-bird': 'icicle',
    'agents-at-table': 'gingerbread',
    'most-thanked-agent': 'bow',
    'files-shared': 'present-green',
    'night-owl': 'bauble-purple',
    'closest-dm': 'mitten',
    'longest-conversation': 'candy-cane',
    'tokens-used': 'lantern',
    'quickest-reply': 'peppermint',
    'busiest-day': 'pudding',
    'tasks-closed': 'present-red',
    'new-channels': 'tree',
    'quiet-month': 'snowflake',
    'conversations-started': 'wreath',
    'favorite-reaction': 'snowman',
    'hardest-worker': 'bauble',
    'in-demand': 'bauble-striped',
    'longest-streak': 'pinecone',
    'weekends-off': 'bauble-snowflake',
    recap: 'star',
};

export function dayOrnament(day: number) {
    const fact = adventFacts[day - 1];
    return (fact ? factOrnament[fact] : 'star') satisfies Ornament;
}
