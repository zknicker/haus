import Foundation
import HausModels
import HausUI
import SwiftUI

@main
struct HausApp: App {
    @UIApplicationDelegateAdaptor(HausAppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            Group {
                #if DEBUG
                if let scene = AvatarGenerationDebugScene.resolve(ProcessInfo.processInfo.arguments) {
                    AvatarGenerationDebugPreview(scene: scene)
                } else if DecisionsFixture.isRequested {
                    DecisionsFixtureShell()
                } else {
                    AuthBoundaryView()
                }
                #else
                AuthBoundaryView()
                #endif
            }
            .hausAccentTint()
            // A widget row or header: queued like a notification tap, so it
            // waits for sign-in and switches Servers before it routes.
            .onOpenURL { url in
                guard let link = HausLink(url: url) else { return }
                PushNotifications.shared.open(link)
            }
            #if DEBUG
            .task { DecisionsWidgetFixture.writeIfRequested() }
            #endif
        }
    }
}
