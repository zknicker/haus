import Foundation

/// Whether a Debug launch asked for the widget fixture: `HAUS_WIDGET_FIXTURE=1`
/// in the environment (`SIMCTL_CHILD_HAUS_WIDGET_FIXTURE=1` through `simctl
/// launch`) or the `--haus-widget-fixture` argument.
enum WidgetFixture {
    static var isRequested: Bool {
        #if DEBUG
        ProcessInfo.processInfo.environment["HAUS_WIDGET_FIXTURE"] == "1"
            || ProcessInfo.processInfo.arguments.contains("--haus-widget-fixture")
        #else
        false
        #endif
    }
}
