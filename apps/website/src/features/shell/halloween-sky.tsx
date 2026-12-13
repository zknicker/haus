import * as React from 'react';
import { useColorThemeDefinition } from '../../hooks/shell/use-color-theme.ts';
import { type SkyMoonLayout, startSkyLoop } from './halloween-sky-loop.ts';

export type HalloweenSkyPlacement = 'band' | 'sidebar';

const moonLayouts: Record<HalloweenSkyPlacement, SkyMoonLayout> = {
    band: { inset: 104, radius: 14, y: 17 },
    sidebar: { inset: 74, radius: 14, y: 17 },
};

export function HalloweenSky({ placement }: { placement: HalloweenSkyPlacement }) {
    const { scene } = useColorThemeDefinition();
    if (scene !== 'moonlit-sky') {
        return null;
    }
    return <HalloweenSkyCanvas placement={placement} />;
}

function HalloweenSkyCanvas({ placement }: { placement: HalloweenSkyPlacement }) {
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const [unavailable, setUnavailable] = React.useState(false);

    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const stop = startSkyLoop(canvas, moonLayouts[placement]);
        if (!stop) {
            setUnavailable(true);
            return;
        }
        return stop;
    }, [placement]);

    if (unavailable) {
        return null;
    }
    return (
        <canvas
            aria-hidden="true"
            className={`halloween-sky halloween-sky--${placement}`}
            ref={canvasRef}
        />
    );
}
