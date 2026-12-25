import * as React from 'react';
import { useResolvedThemeOptional } from '../../components/theme-provider.tsx';
import { useColorThemeDefinition } from '../../hooks/shell/use-color-theme.ts';
import { useLocalToday } from '../advent/local-today.ts';
import { type SleighFlight, startSleighFlight } from './flight.ts';
import {
    clearDebugSleigh,
    getSleighFlownOn,
    markSleighFlown,
    readDebugSleigh,
    useSleighFlownOn,
} from './flown-today.ts';
import { type ArmInput, dayKey, departureHour, shouldArm } from './schedule.ts';

export function SleighRide() {
    const definition = useColorThemeDefinition();
    if (definition.scene !== 'snowy-roofline') {
        return null;
    }
    return <SleighRideSchedule departureHour={departureHour(definition)} />;
}

type Ride =
    | { readonly kind: 'idle' }
    | { readonly forced: boolean; readonly kind: 'armed' }
    | { readonly kind: 'flying' };

const idle: Ride = { kind: 'idle' };

function SleighRideSchedule({ departureHour: hour }: { departureHour: number }) {
    const today = dayKey(useLocalToday());
    const flownOn = useSleighFlownOn();
    const checkedFor = JSON.stringify([flownOn, hour, today]);
    const [ride, setRide] = React.useState<Ride>(() =>
        nextRide({ departureHour: hour, flownOn, today })
    );
    const [heldCheck, setHeldCheck] = React.useState(checkedFor);
    if (heldCheck !== checkedFor) {
        setHeldCheck(checkedFor);
        if (ride.kind === 'idle') {
            setRide(nextRide({ departureHour: hour, flownOn, today }));
        }
    }

    if (ride.kind === 'idle') {
        return null;
    }
    return (
        <SleighRideLayer
            mayDepart={() => ride.kind === 'armed' && (ride.forced || getSleighFlownOn() !== today)}
            onDepart={() => {
                setRide({ kind: 'flying' });
                markSleighFlown(today);
                clearDebugSleigh();
            }}
            onLand={() => setRide(idle)}
        />
    );
}

function nextRide(input: Pick<ArmInput, 'departureHour' | 'flownOn' | 'today'>) {
    const forced = readDebugSleigh();
    const armed = shouldArm({
        ...input,
        forced,
        hour: new Date().getHours(),
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    return (armed ? { forced, kind: 'armed' } : idle) satisfies Ride;
}

function SleighRideLayer({
    mayDepart,
    onDepart,
    onLand,
}: {
    mayDepart: () => boolean;
    onDepart: () => void;
    onLand: () => void;
}) {
    const dark = useResolvedThemeOptional() === 'dark';
    const layerRef = React.useRef<HTMLDivElement | null>(null);
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const flightRef = React.useRef<SleighFlight | null>(null);
    const handleMayDepart = React.useEffectEvent(mayDepart);
    const handleDepart = React.useEffectEvent(onDepart);
    const handleLand = React.useEffectEvent(onLand);

    React.useEffect(() => {
        const layer = layerRef.current;
        const canvas = canvasRef.current;
        if (!(layer && canvas)) {
            return;
        }
        const flight = startSleighFlight(layer, canvas, {
            mayDepart: () => handleMayDepart(),
            onDepart: () => handleDepart(),
            onLand: () => handleLand(),
        });
        flightRef.current = flight;
        return () => {
            flight.stop();
            flightRef.current = null;
        };
    }, []);

    React.useEffect(() => {
        flightRef.current?.setDark(dark);
    }, [dark]);

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute z-1 select-none"
            data-slot="sleigh-ride"
            ref={layerRef}
        >
            <canvas
                className="absolute top-[var(--app-shell-band-height)] left-0 block h-[calc(100%-var(--app-shell-band-height))] w-full"
                ref={canvasRef}
            />
        </div>
    );
}
