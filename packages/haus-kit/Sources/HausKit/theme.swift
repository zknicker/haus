// Generated from Haus desktop CSS with bun scripts/agent-html-tokens/generate-haus-kit.ts
import Foundation

public enum KitMetrics {
    public static let spacing: CGFloat = 3.75
    public static let radius: CGFloat = 5.4
    public static let smallButton: CGFloat = 26.25
    public static let bodySize: CGFloat = 14
    public static let mediaWidth: CGFloat = 176
    public static let mediaHeight: CGFloat = 132
    public static let mediaGap: CGFloat = 7.5
    public static let bubbleX: CGFloat = 14.0625
    public static let bubbleY: CGFloat = 8
    public static let bubbleRadius: CGFloat = 18.5
}

public enum Theme {
    public enum Ink: Int {
        case base, rail, surface, workspace, agent_bubble, peer_bubble, decision_option, raised, line, text, muted, accent, soft, on_accent, success, danger, warning, focus, outline, field_border, composer_focus, segment, secondary, danger_text, danger_wash, success_text, success_wash, warning_text, warning_wash, accent_text, on_danger, disabled_accent, disabled_on_accent, disabled_danger, overlay, tooltip, tooltip_text, default_hover, accent_hover, danger_hover, danger_wash_hover, switch_thumb, switch_hover, chart_1, chart_2, chart_5, reaction_diecut, reaction_puff, reaction_speck, band, card_edge, divider, active_tab, tab_edge, inactive_tab
    }
    static let dark: [UInt32] = [
        0x060607ff, // --background
        0x020203ff, // --sidebar-surface
        0x18181bff, // --surface
        0x0e0e10ff, // --shell-card
        0x1f1f21ff, // --surface-secondary
        0x2a3648ff, // --default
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
        0x00000000, // --field-border
        0xfcfcfc17, // --field-border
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
        0x18181bff, // --overlay
        0x2b2b2eff, // --tooltip
        0xfcfcfcff, // --tooltip-foreground
        0x2e2e31ff, // --default-hover
        0x3592f9ff, // --accent-hover
        0xe15451ff, // --danger-hover
        0xdb3b3e33, // --danger-soft-hover
        0xffffffff, // --white
        0xd4d4d4ff, // --foreground
        0x3987e5ff, // --chart-1
        0xd95926ff, // --chart-2
        0x9f9fa9ff, // --chart-5
        0x0a0a0bff, // --reaction-diecut
        0x787a8673, // --reaction-puff
        0xaaacb8b3, // --reaction-speck
        0x040405ff, // --shell-band-canvas
        0xfcfcfc14, // --shell-card-border
        0xfcfcfc0f, // --shell-band-divider
        0x18181bff, // --shell-tab-active-background
        0xfcfcfc1a, // --shell-tab-active-border
        0xfcfcfc9e, // --shell-tab-foreground-muted
    ]
    static let light: [UInt32] = [
        0xf5f5f6ff, // --background
        0xefeff0ff, // --sidebar-surface
        0xffffffff, // --surface
        0xffffffff, // --shell-card
        0xe9e9eaff, // --surface-secondary
        0xcddcf0ff, // --default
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
        0x00000024, // --field-border
        0x02020337, // --field-border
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
        0xffffffff, // --overlay
        0x18181aff, // --tooltip
        0xfcfcfcff, // --tooltip-foreground
        0xe1e1e2ff, // --default-hover
        0x3592f9ff, // --accent-hover
        0xff5551ff, // --danger-hover
        0xff383c33, // --danger-soft-hover
        0xffffffff, // --white
        0x323235ff, // --foreground
        0x2a78d6ff, // --chart-1
        0xeb6834ff, // --chart-2
        0x9f9fa9ff, // --chart-5
        0xffffffff, // --reaction-diecut
        0xcbcdd68c, // --reaction-puff
        0xaaaebccc, // --reaction-speck
        0xf2f2f3ff, // --shell-band-canvas
        0xe5e5e5ff, // --shell-card-border
        0xf0f0f0ff, // --shell-band-divider
        0xffffffff, // --shell-tab-active-background
        0x18181b1f, // --shell-tab-active-border
        0x18181b80, // --shell-tab-foreground-muted
    ]
    static let sizes: [CGFloat] = [14, 12, 13, 24, 18, 20, 13, 13, 12, 13, 13]
}
