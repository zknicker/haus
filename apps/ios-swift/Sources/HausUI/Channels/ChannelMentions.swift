import HausModels

extension ChannelMemberIDs {
    /// The Captains and people a message mentions.
    public init(mentionedIn blocks: [RichMessageBlock]) {
        var seen = Set<String>()
        let references = blocks.flatMap(\.segments).compactMap { segment in
            if case .reference(let reference) = segment { reference } else { nil }
        }.filter { seen.insert($0.id).inserted }
        self.init(
            agentIDs: references.filter { $0.kind == .agent }.map(\.id),
            userIDs: references.filter { $0.kind == .human }.map(\.id)
        )
    }
}
