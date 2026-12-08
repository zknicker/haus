import websiteConfig from '../../apps/website/vite.config.ts';

const reactDomClient = /react-dom[\\/]cjs[\\/]react-dom-client\.production\.js$/;
const renderEntry = `  renderLanes = nextRenderLanes;
  currentlyRenderingFiber = workInProgress;
  workInProgress.memoizedState = null;`;
const counted = `  renderLanes = nextRenderLanes;
  if (globalThis.__hausRenderCount) globalThis.__hausRenderCount(Component, current === null, props, current === null ? null : current.memoizedProps, current);
  currentlyRenderingFiber = workInProgress;
  workInProgress.memoizedState = null;`;

function renderCountPlugin() {
    let instrumented = false;
    return {
        name: 'haus-perf-render-count',
        enforce: 'pre',
        transform(code, id) {
            if (!reactDomClient.test(id)) {
                return null;
            }
            if (code.split(renderEntry).length !== 2) {
                this.error(
                    'React DOM internals changed; update scripts/perf/render-audit.vite.config.mjs'
                );
            }
            instrumented = true;
            return {
                code: code.replace(renderEntry, counted),
                map: null,
            };
        },
        buildEnd() {
            if (!instrumented) {
                this.error('react-dom-client.production.js was never transformed');
            }
        },
    };
}

export default async (env) => {
    const config = typeof websiteConfig === 'function' ? await websiteConfig(env) : websiteConfig;
    return {
        ...config,
        build: { ...config.build, minify: false },
        plugins: [renderCountPlugin(), ...(config.plugins ?? [])],
    };
};
