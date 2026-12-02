#if DEBUG
import HausUI
import SwiftUI
import UserNotifications

/// The prototype's stand-in app: the stock tab bar, with Home leading with an
/// Inbox entry that carries the open count. The Inbox and each Decision push
/// on Home's stack. A tapped Decision notification opens that Decision.
struct DecisionsFixtureShell: View {
    private enum Route: Hashable { case inbox }

    @State private var model = DecisionsModel(open: DecisionsFixture.open(now: .now))
    @State private var path: [Route] = []
    @State private var tab = "home"
    private let faces = DecisionsFixture.faces()

    var body: some View {
        ShellChromeScope { _ in
            TabView(selection: $tab) {
                Tab("Home", systemImage: "house", value: "home") {
                    NavigationStack(path: $path) {
                        DecisionsHomeStandIn(count: model.open.count, faces: faces) { path = [.inbox] }
                            .navigationDestination(for: Route.self) { _ in
                                DecisionsScreen(model: model, viewerName: DecisionsFixture.viewerName, faces: faces) {}
                            }
                    }
                }
                Tab("Projects", systemImage: "number", value: "projects") { Color.clear }
                Tab("Tasks", systemImage: "list.bullet", value: "tasks") { Color.clear }
                Tab("You", systemImage: "person.crop.circle", value: "you") { Color.clear }
                Tab("Search", systemImage: "magnifyingglass", value: "search", role: .search) { Color.clear }
            }
        }
        .task {
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])
        }
        .onReceive(NotificationCenter.default.publisher(for: DecisionsFixture.openDecision)) { note in
            guard let id = note.object as? String, model.open.contains(where: { $0.id == id }) else { return }
            tab = "home"
            path = [.inbox]
            model.selectedID = id
        }
    }
}

/// Home as the prototype needs it: the Inbox entry first, then the Captains
/// and Recent the real Home shows, drawn plainly.
private struct DecisionsHomeStandIn: View {
    let count: Int
    let faces: [String: Image]
    let onInbox: () -> Void

    var body: some View {
        List {
            Section {
                Button(action: onInbox) {
                    HStack(spacing: 12) {
                        Image(systemName: "tray.full")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(.white)
                            .frame(width: 34, height: 34)
                            .background(Color.accentColor, in: .rect(cornerRadius: 9, style: .continuous))
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Inbox").font(.body.weight(.semibold))
                            Text(count == 0 ? "Nothing needs you" : "\(count) things need you")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        if count > 0 {
                            Text("\(count)")
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                                .foregroundStyle(.white)
                                .padding(.horizontal, 8)
                                .frame(minWidth: 24, minHeight: 24)
                                .background(.red, in: .capsule)
                        }
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.tertiary)
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
            Section("Captains") {
                HStack(spacing: 14) {
                    captain("Blippy", id: "agent_blippy")
                    captain("Tiny", id: "agent_tiny")
                }
            }
            Section("Recent") {
                Label("#product", systemImage: "number")
                Label("#ads", systemImage: "number")
                Label("Fix checkout tax rounding", systemImage: "circle.dashed")
            }
        }
        .navigationTitle("Home")
    }

    private func captain(_ name: String, id: String) -> some View {
        VStack(spacing: 4) {
            DecisionFaceStandIn(image: faces[id])
            Text(name).font(.caption)
        }
    }
}

private struct DecisionFaceStandIn: View {
    let image: Image?

    var body: some View {
        (image ?? Image(systemName: "person.crop.square"))
            .resizable()
            .scaledToFill()
            .frame(width: 44, height: 44)
            .clipShape(.rect(cornerRadius: 12, style: .continuous))
    }
}
#endif
