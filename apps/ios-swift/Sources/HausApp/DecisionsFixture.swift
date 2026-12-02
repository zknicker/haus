#if DEBUG
import HausModels
import HausUI
import SwiftUI
import UIKit

/// The Decisions prototype's fixture: five open Decisions addressed to Zach,
/// in arrival order, from the demo Server's Captains. Launch a Debug build
/// with `HAUS_DECISIONS_FIXTURE=1` to open the app on a stand-in shell
/// instead of signing in.
enum DecisionsFixture {
    static var isRequested: Bool {
        ProcessInfo.processInfo.environment["HAUS_DECISIONS_FIXTURE"] == "1"
    }

    static let viewerName = "Zach"
    static let blippy = DecisionAuthor(captainID: "agent_blippy", captainName: "Blippy")
    static let crew = DecisionAuthor(captainID: "agent_blippy", captainName: "Blippy", isCrew: true)
    static let tiny = DecisionAuthor(captainID: "agent_tiny", captainName: "Tiny")

    static func open(now: Date) -> [DecisionPresentation] {
        func ago(_ minutes: Double) -> Date { now.addingTimeInterval(-minutes * 60) }
        return [
            DecisionPresentation(
                id: "decision_nurse", author: tiny, source: "#ads",
                question: "Pause \"nurse life\" for good?",
                evidence: ["$9.70 spent, no sales in 30 days", "Spend rose every day last week"],
                media: .chartImage(fileName: "nurse-life-spend-30d.png", [0.2, 0.3, 0.25, 0.4, 0.5, 0.45, 0.6, 0.7, 0.65, 0.9]),
                options: [
                    DecisionOption("Pause it", recommended: true), DecisionOption("Give it a week"),
                    DecisionOption("Cut the bid in half"), DecisionOption("Ask me Friday"),
                ],
                due: DecisionDue("Past due", isPast: true), createdAt: ago(26 * 60)
            ),
            DecisionPresentation(
                id: "decision_hoodie", author: blippy, source: "Blippy",
                question: "Which hoodie should I list?",
                evidence: ["Stress relief hoodie views up 929% on Etsy", "Trademark check clear"],
                media: .designs([DecisionDesign("Calm mode", color: 0x8FB8A8), DecisionDesign("Deep breath", color: 0xC9A27E)]),
                options: [DecisionOption("List A · Calm mode", recommended: true), DecisionOption("List B · Deep breath"), DecisionOption("Neither")],
                createdAt: ago(360)
            ),
            DecisionPresentation(
                id: "decision_budget", author: tiny, source: "#ads",
                question: "Raise Monday's ad budget to $90?",
                evidence: ["Cyber Monday forecast $15.1B", "7-day ROAS 2.6"],
                media: .bars(title: "ROAS by campaign, 7 days", [
                    DecisionBar("Cat dad gift", 3.4), DecisionBar("Retro camping", 2.9),
                    DecisionBar("Stress relief", 2.5), DecisionBar("Nurse life", 0.0),
                ]),
                options: [DecisionOption("Raise to $90", recommended: true), DecisionOption("Keep $60")],
                createdAt: ago(120)
            ),
            DecisionPresentation(
                id: "decision_tax", author: crew, source: "Fix checkout tax rounding",
                question: "Found it and fixed it. Merge it?",
                evidence: ["Broke on carts over $1,000 after Tuesday's currency change", "Tested with a $1,240 cart", "All 318 checks pass · PR #482"],
                options: [DecisionOption("Merge it", recommended: true), DecisionOption("Show me the change first")],
                createdAt: ago(52)
            ),
            DecisionPresentation(
                id: "decision_cyber", author: blippy, source: "#product",
                question: "Join Etsy Cyber Specials before midnight?",
                evidence: ["Five best sellers qualify", "Deadline 11:59 PM tonight", "Last year: +30% Cyber Monday orders"],
                options: [DecisionOption("Enroll all five", recommended: true), DecisionOption("Only the top two"), DecisionOption("Skip this year")],
                due: DecisionDue("Due tonight"), createdAt: ago(24)
            ),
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

    /// A tapped Decision notification, handed from the app delegate to the
    /// shell, which opens that Decision.
    static let openDecision = Notification.Name("HausDecisionsFixtureOpenDecision")
}
#endif
