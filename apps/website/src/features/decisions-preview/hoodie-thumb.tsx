export function HoodieThumb({ phrase }: { phrase: string }) {
    return (
        <div className="bg-default flex aspect-square items-center justify-center rounded-xl">
            <svg
                aria-label={`Hoodie design: ${phrase}`}
                className="h-4/5"
                role="img"
                viewBox="0 0 120 110"
            >
                <path
                    d="M44 12c4-6 28-6 32 0l22 10c6 3 9 7 10 13l6 44c1 4-2 7-6 7h-9l-2-28v56H23V58l-2 28h-9c-4 0-7-3-6-7l6-44c1-6 4-10 10-13z"
                    fill="var(--snow)"
                    stroke="color-mix(in oklab, var(--eclipse) 18%, transparent)"
                    strokeLinejoin="round"
                    strokeWidth="1"
                />
                <path
                    d="M44 12c2 10 8 16 16 16s14-6 16-16M54 27v12M66 27v12"
                    fill="none"
                    stroke="color-mix(in oklab, var(--eclipse) 18%, transparent)"
                    strokeLinecap="round"
                    strokeWidth="1"
                />
                <text
                    fill="var(--eclipse)"
                    fontSize="9"
                    fontWeight="700"
                    letterSpacing="-0.2"
                    textAnchor="middle"
                    x="60"
                    y="62"
                >
                    {phrase}
                </text>
                <path
                    className="stroke-accent"
                    d="M42 70c6-3 12 3 18 0s12-3 18 0"
                    fill="none"
                    strokeLinecap="round"
                    strokeWidth="1.5"
                />
            </svg>
        </div>
    );
}
