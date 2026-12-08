export const hausFastifyOptions = {
    bodyLimit: 12 * 1024 * 1024,
    logger: false,
    routerOptions: { maxParamLength: 5000 },
} as const;
