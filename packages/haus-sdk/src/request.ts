export interface HausRequestOptions {
    body?: unknown;
    headers?: HeadersInit;
    method?: string;
    query?: Record<string, number | string | null | undefined>;
}

export interface HausRequester {
    request<T>(pathname: string, options?: HausRequestOptions): Promise<T>;
}
