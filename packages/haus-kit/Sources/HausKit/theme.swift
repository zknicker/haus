// Generated from Haus desktop CSS with bun scripts/agent-html-tokens/generate-haus-kit.ts
import Foundation

public enum KitMetrics {
    public static let bodySize: CGFloat = 14
    public static let bubbleX: CGFloat = 14.0625
    public static let bubbleY: CGFloat = 8
    public static let bubbleRadius: CGFloat = 18.5
}

enum Theme {
    enum Ink: Int {
        case base, rail, surface, workspace, agent_bubble, decision_option, raised, line, text, muted, accent, soft, on_accent, success, danger, warning, focus, outline, segment, secondary, danger_text, danger_wash, success_text, success_wash, warning_text, warning_wash, accent_text, on_danger, disabled_accent, disabled_on_accent, disabled_danger
    }
    static let dark: [UInt32] = [
        0x060607ff, // --background
        0x020203ff, // --sidebar-surface
        0x18181bff, // --surface
        0x0e0e10ff, // --shell-card
        0x1f1f21ff, // --surface-secondary
        0x262728ff, // --surface-tertiary
        0x27272aff, // --default
        0x28282cff, // --border
        0xfcfcfcff, // --foreground
        0x9f9fa9ff, // --muted
        0x0485f7ff, // --accent
        0x0485f71f, // --accent-soft
        0xfcfcfcff, // --accent-foreground
        0x17c964ff, // --success
        0xdb3b3eff, // --danger
        0xf7b750ff, // --warning
        0xadadaeff, // --focus
        0xfcfcfc24, // --button-outline-edge
        0x46464cff, // --segment
        0x232325ff, // --surface-secondary
        0xeb7872ff, // --danger-soft-foreground
        0xdb3b3e26, // --danger-soft
        0x74d88fff, // --success-soft-foreground
        0x17c9641f, // --success-soft
        0xf9cb86ff, // --warning-soft-foreground
        0xf7b7501f, // --warning-soft
        0x61a8fbff, // --accent-soft-foreground
        0xfcfcfcff, // --danger-foreground
        0x0485f780, // --accent
        0xfcfcfc80, // --accent-foreground
        0xdb3b3e80, // --danger
    ]
    static let light: [UInt32] = [
        0xf5f5f6ff, // --background
        0xefeff0ff, // --sidebar-surface
        0xffffffff, // --surface
        0xffffffff, // --shell-card
        0xe9e9eaff, // --surface-secondary
        0xffffffff, // --surface
        0xebebecff, // --default
        0xdededeff, // --border
        0x18181bff, // --foreground
        0x71717aff, // --muted
        0x0485f7ff, // --accent
        0x0485f726, // --accent-soft
        0xfcfcfcff, // --accent-foreground
        0x17c964ff, // --success
        0xff383cff, // --danger
        0xf5a524ff, // --warning
        0x4d4d50ff, // --focus
        0x18181b24, // --button-outline-edge
        0xffffffff, // --segment
        0xe9e9eaff, // --surface-secondary
        0xa43433ff, // --danger-soft-foreground
        0xff383c26, // --danger-soft
        0x2b7745ff, // --success-soft-foreground
        0x17c96426, // --success-soft
        0x855f2eff, // --warning-soft-foreground
        0xf5a52426, // --warning-soft
        0x1e63aeff, // --accent-soft-foreground
        0xfcfcfcff, // --danger-foreground
        0x0485f780, // --accent
        0xfcfcfc80, // --accent-foreground
        0xff383c80, // --danger
    ]
    static let sizes: [CGFloat] = [14, 12, 13, 24, 18, 20, 13, 13, 12]
}
