import * as React from 'react';
import { useColorThemeDefinition } from '../../hooks/shell/use-color-theme.ts';
import { type SkyMoonLayout, startSkyLoop } from './halloween-sky-loop.ts';

const moonLayout: SkyMoonLayout = { inset: 36, radius: 14, y: 24 };

export function HalloweenSky() {
    const { scene } = useColorThemeDefinition();
    if (scene !== 'moonlit-sky') {
        return null;
    }
    return <HalloweenSkyCanvas />;
}

function HalloweenSkyCanvas() {
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const [unavailable, setUnavailable] = React.useState(false);

    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const stop = startSkyLoop(canvas, moonLayout);
        if (!stop) {
            setUnavailable(true);
            return;
        }
        return stop;
    }, []);

    if (unavailable) {
        return null;
    }
    return <canvas aria-hidden="true" className="halloween-sky" ref={canvasRef} />;
}
