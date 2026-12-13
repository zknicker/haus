import { startSkyLoop } from './halloween-sky-loop.ts';

function start() {
    const canvas = document.querySelector<HTMLCanvasElement>('#sky');
    if (!canvas) {
        throw new Error('Missing sky canvas');
    }
    document.documentElement.classList.add('macos-electron');
    const stop = startSkyLoop(canvas, { inset: 74, radius: 14, y: 17 });
    const gl = canvas.getContext('webgl');
    const contextLoss = gl?.getExtension('WEBGL_lose_context');
    if (!(stop && gl && contextLoss)) {
        throw new Error('Sky fixture needs WebGL and context-loss events');
    }

    return {
        blur() {
            document.documentElement.classList.add('window-blurred');
            window.dispatchEvent(new Event('blur'));
        },
        isLost: () => gl.isContextLost(),
        loseContext() {
            return new Promise<boolean>((resolve) => {
                canvas.addEventListener(
                    'webglcontextlost',
                    (event) => resolve(event.defaultPrevented),
                    { once: true }
                );
                contextLoss.loseContext();
            });
        },
        restoreContext() {
            return new Promise<void>((resolve) => {
                canvas.addEventListener('webglcontextrestored', () => resolve(), { once: true });
                contextLoss.restoreContext();
            });
        },
        stop,
        time() {
            const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
            if (!program) {
                return null;
            }
            const location = gl.getUniformLocation(program, 'u_time');
            return location ? Number(gl.getUniform(program, location)) : null;
        },
    };
}

declare global {
    interface Window {
        halloweenSkyFixture: ReturnType<typeof start>;
    }
}

window.halloweenSkyFixture = start();
