import { createStoredWidth } from '../../hooks/shell/stored-width.ts';

export const panelWidths = {
    details: createStoredWidth('haus.agentPanel.width', { default: 400, max: 640, min: 320 }),
    work: createStoredWidth('haus.workPanel.width', { default: 640, max: 1600, min: 360 }),
} as const;

export const panelTakesOverBelow = 768;

export type PanelSize = keyof typeof panelWidths;
