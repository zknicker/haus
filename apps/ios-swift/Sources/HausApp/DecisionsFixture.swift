#if DEBUG
import HausModels
import HausUI
import SwiftUI
import UIKit

/// The Decisions prototype's fixture: five ranked open decisions and two in
/// progress, from the demo Server's Captains. Launch a Debug build with
/// `HAUS_DECISIONS_FIXTURE=1` to open the app on Decisions in a stock tab
/// shell instead of signing in.
enum DecisionsFixture {
    static var isRequested: Bool {
        ProcessInfo.processInfo.environment["HAUS_DECISIONS_FIXTURE"] == "1"
    }

    static let blippy = DecisionAuthor(captainID: "agent_blippy", captainName: "Blippy")
    static let crew = DecisionAuthor(captainID: "agent_blippy", captainName: "Blippy", isCrew: true)
    static let tiny = DecisionAuthor(captainID: "agent_tiny", captainName: "Tiny")

    static func open(now: Date) -> [DecisionPresentation] {
        func ago(_ minutes: Double) -> Date { now.addingTimeInterval(-minutes * 60) }
        return [
            DecisionPresentation(
                id: "decision_cyber", author: blippy, question: "Join Etsy Cyber Specials before midnight?",
                evidence: ["Five best sellers qualify", "Deadline 11:59 PM tonight", "Last year: +30% Cyber Monday orders"],
                originalAsk: "Keep an eye on Etsy promos for the shop",
                options: [DecisionOption("Enroll all five", recommended: true), DecisionOption("Only the top two"), DecisionOption("Skip this year")],
                priority: .urgent, createdAt: ago(24)
            ),
            DecisionPresentation(
                id: "decision_tax", author: crew, question: "Fix checkout tax rounding · Found it and fixed it. Merge it?",
                evidence: ["Broke on carts over $1,000 after Tuesday's currency change", "Tested with a $1,240 cart", "All 318 checks pass · PR #482"],
                originalAsk: "Fix checkout tax rounding",
                options: [DecisionOption("Merge it", recommended: true), DecisionOption("Show me the change first")],
                priority: .high, createdAt: ago(52)
            ),
            DecisionPresentation(
                id: "decision_hoodie", author: blippy, question: "Which hoodie should I list?",
                evidence: ["Stress relief hoodie views up 929% on Etsy", "Trademark check clear"],
                originalAsk: "Find our next hoodie design",
                media: .designs([DecisionDesign("Calm mode", color: 0x8FB8A8), DecisionDesign("Deep breath", color: 0xC9A27E)]),
                options: [DecisionOption("List A · Calm mode", recommended: true), DecisionOption("List B · Deep breath"), DecisionOption("Neither")],
                priority: .high, createdAt: ago(360)
            ),
            DecisionPresentation(
                id: "decision_budget", author: tiny, question: "Raise Monday's ad budget to $90?",
                evidence: ["Cyber Monday forecast $15.1B", "7-day ROAS 2.6"],
                originalAsk: "Keep ad spend under $60 a day unless it's worth it",
                media: .bars(title: "ROAS by campaign, 7 days", [
                    DecisionBar("Cat dad gift", 3.4), DecisionBar("Retro camping", 2.9),
                    DecisionBar("Stress relief", 2.5), DecisionBar("Nurse life", 0.0),
                ]),
                options: [DecisionOption("Raise to $90", recommended: true), DecisionOption("Keep $60")],
                priority: .normal, createdAt: ago(120)
            ),
            DecisionPresentation(
                id: "decision_nurse", author: tiny, question: "Pause \"nurse life\" for good?",
                evidence: ["$9.70 spent, no sales in 30 days"],
                originalAsk: "Cut ads that aren't selling",
                options: [DecisionOption("Pause it", recommended: true), DecisionOption("Give it a week")],
                priority: .normal, createdAt: ago(26 * 60)
            ),
        ]
    }

    static func working(now: Date) -> [DecisionWork] {
        [
            DecisionWork(id: "work_listings", title: "Rewrite 5 rejected listings", author: blippy, startedAt: now.addingTimeInterval(-3600)),
            DecisionWork(id: "work_onboarding", title: "Onboarding email copy", author: crew, startedAt: now.addingTimeInterval(-3 * 3600)),
        ]
    }

    static func faces() -> [String: Image] {
        ["agent_blippy": "blippy", "agent_tiny": "tiny"].reduce(into: [:]) { faces, entry in
            guard let url = Bundle.main.url(forResource: entry.value, withExtension: "png", subdirectory: "WidgetFixtureAvatars"),
                  let image = UIImage(contentsOfFile: url.path)
            else { return }
            faces[entry.key] = Image(uiImage: image)
        }
    }
}

/// The prototype's stand-in shell: the app's stock tab bar with Decisions
/// beside Home. Only Decisions has content.
struct DecisionsFixtureShell: View {
    @State private var model = DecisionsModel(
        open: DecisionsFixture.open(now: .now),
        working: DecisionsFixture.working(now: .now),
        selectedID: "decision_cyber"
    )
    @State private var tab = "decisions"
    private let faces = DecisionsFixture.faces()

    var body: some View {
        ShellChromeScope { _ in
            TabView(selection: $tab) {
                Tab("Home", systemImage: "house", value: "home") { Color.clear }
                Tab("Decisions", systemImage: "checklist", value: "decisions") {
                    DecisionsScreen(model: model, faces: faces) {}
                }
                Tab("Projects", systemImage: "number", value: "projects") { Color.clear }
                Tab("Tasks", systemImage: "list.bullet", value: "tasks") { Color.clear }
                Tab("You", systemImage: "person.crop.circle", value: "you") { Color.clear }
                Tab("Search", systemImage: "magnifyingglass", value: "search", role: .search) { Color.clear }
            }
        }
    }
}
#endif
