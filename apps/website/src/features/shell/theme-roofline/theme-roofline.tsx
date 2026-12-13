import * as React from 'react';
import { useResolvedThemeOptional } from '../../../components/theme-provider.tsx';
import { useColorThemeDefinition } from '../../../hooks/shell/use-color-theme.ts';
import { useRooflineSnow } from '../../../hooks/shell/use-roofline-snow.ts';
import { armLightsOn } from './lights-on.ts';
import type { RooflinePlacement } from './measure.ts';
import { type Roofline, startRoofline } from './scene.ts';

export function ThemeRoofline({ placement }: { placement: RooflinePlacement }) {
    const { scene } = useColorThemeDefinition();
    const shown = scene === 'snowy-roofline';
    React.useEffect(() => {
        if (!shown) {
            armLightsOn();
        }
    }, [shown]);
    if (!shown) {
        return null;
    }
    return <RooflineCanvases key={placement} placement={placement} />;
}

function RooflineCanvases({ placement }: { placement: RooflinePlacement }) {
    const snow = useRooflineSnow();
    const dark = useResolvedThemeOptional() === 'dark';
    const rootRef = React.useRef<HTMLDivElement | null>(null);
    const flurriesRef = React.useRef<HTMLCanvasElement | null>(null);
    const bulbsRef = React.useRef<HTMLCanvasElement | null>(null);
    const snowRef = React.useRef<HTMLCanvasElement | null>(null);
    const rooflineRef = React.useRef<Roofline | null>(null);

    React.useEffect(() => {
        const root = rootRef.current;
        const flurries = flurriesRef.current;
        const bulbs = bulbsRef.current;
        const snowLayer = snowRef.current;
        if (!(root && flurries && bulbs && snowLayer)) {
            return;
        }
        const roofline = startRoofline({ bulbs, flurries, root, snow: snowLayer }, placement);
        rooflineRef.current = roofline;
        return () => {
            roofline.stop();
            rooflineRef.current = null;
        };
    }, [placement]);

    React.useEffect(() => {
        rooflineRef.current?.update({ dark, snow });
    }, [dark, snow]);

    return (
        <div
            aria-hidden="true"
            className={`theme-roofline theme-roofline--${placement}`}
            ref={rootRef}
        >
            <canvas className="theme-roofline__flurries" ref={flurriesRef} />
            <canvas className="theme-roofline__bulbs" ref={bulbsRef} />
            <canvas className="theme-roofline__snow" ref={snowRef} />
        </div>
    );
}
