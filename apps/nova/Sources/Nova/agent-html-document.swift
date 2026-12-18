import AppKit
import HausKit
import WebKit

/// Documents for Agent-authored HTML. Containment is the load: `loadHTMLString(_, baseURL: nil)`
/// gives an opaque origin, each frame gets a non-persistent store, and a CSP pins every source.
@MainActor enum AgentHtmlDocument {
    static let sizeMessage = "hausVisualSize"
    static let heights = (fallback: CGFloat(240), min: CGFloat(120), max: CGFloat(100_000))

    /// The web's `buildVisualSrcDoc`: CSP, tokens and base styles, a size reporter, then the body.
    static func visual(_ html: String, palette: Palette, light: Bool) -> String {
        "<!doctype html><html><head><meta charset=\"utf-8\">" + policy(pageCsp)
            + "<style>" + tokens(palette, light: light) + baseStyles + "</style><script>" + reporter
            + "</script></head><body>" + html + "</body></html>"
    }

    /// Install the policy before parsing any markup supplied by the document.
    static func page(_ html: String, palette: Palette, light: Bool) -> String {
        "<!doctype html><html><head><meta charset=\"utf-8\">" + policy(pageCsp)
            + "<style>" + tokens(palette, light: light) + "</style></head><body>" + html + "</body></html>"
    }

    /// A static notice in the viewer, never Agent markup.
    static func notice(_ text: String, palette: Palette, light: Bool) -> String {
        let escaped = text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
        return page("<!doctype html><html><body><p role=\"status\" style=\"margin:48px auto;text-align:center;color:var(--muted-foreground)\">"
            + escaped + "</p></body></html>", palette: palette, light: light)
    }

    static func configuration(scripts: Bool) -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.defaultWebpagePreferences.allowsContentJavaScript = scripts
        config.suppressesIncrementalRendering = true
        return config
    }

    static func clamp(_ height: Double) -> CGFloat? {
        guard height.isFinite, height > 0 else { return nil }
        return min(heights.max, max(heights.min, ceil(CGFloat(height))))
    }

    private static func policy(_ csp: String) -> String {
        "<meta http-equiv=\"Content-Security-Policy\" content=\"\(csp)\">"
    }

    private static let pageCsp = [
        "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
        "connect-src 'none'", "img-src data: blob:", "font-src data:", "form-action 'none'", "base-uri 'none'",
    ].joined(separator: "; ")

    private static func tokens(_ palette: Palette, light: Bool) -> String {
        func hex(_ ink: Theme.Ink) -> String {
            let c = palette[ink].usingColorSpace(.sRGB) ?? palette[ink]
            let parts = [c.redComponent, c.greenComponent, c.blueComponent, c.alphaComponent]
            return "#" + parts.map { String(format: "%02x", Int(round($0 * 255))) }.joined()
        }
        let pairs: [(String, String)] = [
            ("--background", "transparent"), ("--foreground", hex(.text)), ("--muted-foreground", hex(.muted)),
            ("--surface", hex(.surface)), ("--surface-secondary", hex(.raised)), ("--border", hex(.line)),
            ("--accent", hex(.accent)), ("--accent-foreground", hex(.accent_text)), ("--success", hex(.success)),
            ("--warning", hex(.warning)), ("--danger", hex(.danger)), ("--chart-1", "#3b82f6"),
            ("--chart-2", "#f97316"), ("--chart-3", "#14b8a6"), ("--chart-4", "#eab308"), ("--chart-5", "#71717a"),
            ("--font-sans", "-apple-system, system-ui, sans-serif"), ("--app-ui-font-size", "14px"),
            ("--radius", "\(Int(KitMetrics.radius))px"), ("--pad-sm", "6px"), ("--pad-md", "12px"),
        ]
        return ":root { color-scheme: \(light ? "light" : "dark"); " + pairs.map { "\($0.0): \($0.1);" }.joined() + " }\n"
    }

    private static let baseStyles = """
    * { box-sizing: border-box; }
    body { accent-color: var(--accent); margin: 0; padding: 8px 0; background: transparent; color: var(--foreground); font-family: var(--font-sans); font-size: 14px; line-height: 1.5; -webkit-font-smoothing: antialiased; -webkit-text-size-adjust: 100%; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; } th, td { padding: 8px 12px; text-align: left; }
    td { color: var(--muted-foreground); } tr { border-bottom: 1px solid var(--border); }
    :is(input, select, textarea, button):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    """

    private static let reporter = """
    (function () {
      var report = function () {
        var body = document.body;
        var height = Math.ceil(body ? body.offsetHeight : document.documentElement.scrollHeight);
        var webkit = window.webkit;
        if (webkit && webkit.messageHandlers && webkit.messageHandlers.hausVisualSize) {
          webkit.messageHandlers.hausVisualSize.postMessage(height);
        }
      };
      addEventListener('DOMContentLoaded', function () {
        report();
        if (typeof ResizeObserver === 'function' && document.body) { new ResizeObserver(report).observe(document.body); }
      });
      addEventListener('load', report);
    })();
    """
}
