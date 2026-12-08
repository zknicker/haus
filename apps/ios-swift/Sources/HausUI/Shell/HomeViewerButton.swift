import SwiftUI

/// Every tab root's header avatar: the viewer's photo, which opens Settings, as
/// the desktop rail's avatar menu does. A 28 pt avatar with the full 44 pt to
/// tap and none of the bar's glass behind it, last in the header. Absent until
/// the viewer loads.
public struct ViewerToolbarItem: ToolbarContent {
    let viewer: HomeViewerPresentation?
    let action: () -> Void

    public init(viewer: HomeViewerPresentation?, action: @escaping () -> Void) {
        self.viewer = viewer
        self.action = action
    }

    public var body: some ToolbarContent {
        ToolbarItem(placement: .primaryAction) {
            if let viewer {
                ViewerButton(viewer: viewer, action: action)
            }
        }
        #if os(iOS)
        .sharedBackgroundVisibility(.hidden)
        #endif
    }
}

private struct ViewerButton: View {
    let viewer: HomeViewerPresentation
    let action: () -> Void

    @ScaledMetric(relativeTo: .body) private var side: CGFloat = 28

    var body: some View {
        Button(action: action) {
            AvatarView(name: viewer.name, url: viewer.avatarURL, size: min(side, 36))
                .frame(minWidth: HausDensity.hitTarget, minHeight: HausDensity.hitTarget)
                .contentShape(.rect)
        }
        .buttonStyle(.pressable)
        .accessibilityLabel("Settings")
        .accessibilityValue(viewer.name)
    }
}
