import Foundation
import HausModels
import HausUI

extension HausStore {
    /// Reads — and so subscribes the calling view body to — every observable
    /// directory field the projections resolve names, avatars, and presence
    /// from. The memoized projections skip the work, never the observation: a
    /// cached answer has to leave its caller subscribed to exactly what a
    /// rebuilt one would.
    func trackProjectionDirectory() {
        // Presence reaches rows through `availability(for:)`, which only the
        // rebuild path calls.
        _ = lifecycleAvailability.count
        _ = agentsByID
        _ = membersByID
        // Channel references resolve their label from the Chat list, so a
        // renamed channel has to reach a drawn row.
        _ = chatsByID
        // Shared artifact chips: the open Server's slug decides which links
        // are library links, and a loaded title retitles a chip.
        syncSharedArtifactScope()
        _ = sharedArtifactRevision
    }

    /// The Agent directory as an index. `HausStore` rebuilds it with the
    /// Agent list, so resolving an author or a mention is a dictionary read
    /// rather than a scan of every Agent per row.
    var agentsByID: [String: AgentSummary] {
        let list = agents
        if let cached = projections.agentsByID { return cached }
        let index = Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        projections.agentsByID = index
        return index
    }

    /// The Chat list as an index, resolving a `chat://` reference's live name
    /// without scanning every Chat per row.
    var chatsByID: [String: ChatSummary] {
        let list = chats
        if let cached = projections.chatsByID { return cached }
        let index = Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        projections.chatsByID = index
        return index
    }

    var membersByID: [String: MemberSummary] {
        let list = members?.members ?? []
        if let cached = projections.membersByID { return cached }
        let index = Dictionary(list.map { ($0.userID, $0) }, uniquingKeysWith: { first, _ in first })
        projections.membersByID = index
        return index
    }

    /// The transcript the canvas renders.
    ///
    /// The Chat route calls this on every evaluation — every keyboard inset
    /// change, every engagement tick — so the result is memoized per
    /// Chat. It is rebuilt only when one of its inputs is written: the Chat's
    /// page, its optimistic rows, the Agent and Member directories, and the
    /// lifecycle presence overlay. Each of those is a `HausStore` accessor
    /// whose setter retires this cache, so a stale row is not expressible.
    /// A rebuild reuses each unchanged message's parsed body.
    func messagePresentations(chatID: String) -> [MessagePresentation] {
        trackProjectionDirectory()
        let page = messagesByChatID[chatID]
        let pending = pendingMessagesByChatID[chatID] ?? []
        if let cached = projections.messagePresentationsByChatID[chatID] { return cached }

        let rows = durableMessagePresentations(page) + pendingMessagePresentations(pending, page: page)
        projections.messagePresentationsByChatID[chatID] = rows
        return rows
    }

    func durableMessagePresentations(_ page: ChatMessagePage?) -> [MessagePresentation] {
        guard let page else { return [] }
        let tasksByOrigin = TaskPreviewProjection.presentations(page.tasks) { message in
            actorPresentation(agentID: message.authorAgentID, userID: message.authorUserID)
        }
        return page.messages.compactMap { message in
            // A picked option shows on its Decision; only a written answer stays as a reply.
            if message.body?.decisionReply?.optionIndex != nil { return nil }
            guard let author = authorPresentation(message.author) else { return nil }
            // Resolved here so the body goes through the parser that knows the
            // Server's Agents and members, and the trimmed string and its
            // segments always describe each other.
            let isDecisionReply = message.body?.decisionReply != nil
            let parsed = parsedBody(id: message.id, content: message.content, chatID: message.chatID)
            return MessagePresentation(
                id: message.id,
                author: author,
                content: parsed.body,
                createdAt: message.createdAt,
                attachments: message.attachments.map(attachmentPresentation),
                sequence: message.sequence,
                inlineReply: message.reply.flatMap { reply in
                    isDecisionReply ? decisionReplyParent(reply.parent, page: page) : replyReferencePresentation(reply.parent)
                },
                claim: message.claim.map(claimPresentation),
                reactions: reactionPresentations(message.reactions),
                richBlocks: parsed.richBlocks,
                visualBody: parsed.visuals,
                cause: message.cause.flatMap(MessageCausePresentation.init),
                channelPosts: message.channelPosts,
                captainPosts: captainPostPresentations(message),
                tasks: tasksByOrigin[message.id] ?? [],
                decision: message.body?.decision.map { decisionCard($0, page: page) },
                runID: message.runID
            )
        }
    }

    /// What a message in a Captain's chat led that Captain to say to others.
    private func captainPostPresentations(_ message: ChatMessage) -> [CaptainPostPresentation] {
        guard let ownerID = chatsByID[message.chatID]?.captainID,
              let owner = actorPresentation(agentID: ownerID, userID: nil)
        else { return [] }
        return message.channelPosts.compactMap { post in
            guard let captain = post.captain else { return nil }
            let agent = agentsByID[captain.agentID]
            let parsed = parsedBody(id: post.messageID, content: captain.content, chatID: post.chatID)
            return CaptainPostPresentation(
                recipient: MessageAuthorPresentation(
                    id: captain.agentID,
                    name: agent?.displayName ?? post.channelName,
                    avatarURL: resolvedAvatarURL(agent?.avatarURL),
                    kind: .captain,
                    tint: agentTint(agentID: captain.agentID)
                ),
                message: MessagePresentation(
                    id: post.messageID,
                    author: owner,
                    content: parsed.body,
                    createdAt: captain.createdAt,
                    richBlocks: parsed.richBlocks,
                    visualBody: parsed.visuals
                )
            )
        }
    }

    /// An optimistic row is projected only until the page carries its nonce.
    /// The Store retires it in the same pass the page lands, and both rows carry
    /// the same id once the send receipt has been adopted — so this filter is
    /// what guarantees the transcript shows one row, never the pair.
    private func pendingMessagePresentations(
        _ pending: [PendingChatMessage],
        page: ChatMessagePage?
    ) -> [MessagePresentation] {
        let unsettled = OptimisticMessageRow.unsettled(pending, page: page?.messages ?? [])
        guard !unsettled.isEmpty else { return [] }
        let viewer = viewerAuthorPresentation
        return unsettled.map { message in
            // An optimistic row goes through the same body resolution as a
            // durable one, so its mentions survive the trust check even when
            // trimming changes the string the composer staged.
            let parsed = parsedBody(id: message.id, content: message.content, chatID: message.chatID)
            return MessagePresentation(
                id: message.id,
                author: viewer,
                content: parsed.body,
                createdAt: message.createdAt,
                attachments: message.attachments.map(\.presentation),
                inlineReply: message.inlineReply,
                isPending: true,
                isSendFailed: message.sendState.isFailed,
                sendRefusal: message.sendState.refusal,
                canAddAndSend: mentionedOutsiders(message, blocks: parsed.richBlocks) != nil,
                richBlocks: parsed.richBlocks,
                visualBody: parsed.visuals
            )
        }
    }

    func attachmentPresentation(_ attachment: AttachmentMetadata) -> MessageAttachmentPresentation {
        MessageAttachmentPresentation(
            id: attachment.id,
            filename: attachment.filename,
            mediaType: attachment.mediaType,
            sizeBytes: attachment.sizeBytes
        )
    }

    func claimPresentation(_ claim: MessageClaim) -> ClaimPresentation {
        let status: ClaimStatusPresentation = switch claim.status {
        case .todo: .todo
        case .inProgress: .inProgress
        case .inReview: .inReview
        case .done: .done
        case .closed: .closed
        }
        return ClaimPresentation(
            number: claim.number,
            origin: claim.origin,
            status: status,
            assignee: actorPresentation(agentID: claim.assigneeAgentID, userID: nil),
            creator: actorPresentation(agentID: claim.createdByAgentID, userID: claim.createdByUserID)
        )
    }

    func actorPresentation(
        agentID: String?,
        userID: String?
    ) -> MessageAuthorPresentation? {
        if let agentID {
            let agent = agentsByID[agentID]
            return MessageAuthorPresentation(
                id: agentID,
                name: agent?.displayName ?? "Deleted Captain",
                avatarURL: resolvedAvatarURL(agent?.avatarURL),
                presence: agent.map { presence(availability(for: $0)) },
                kind: .captain,
                tint: agentTint(agentID: agentID)
            )
        }
        if let userID {
            let member = membersByID[userID]
            return MessageAuthorPresentation(
                id: userID,
                name: member?.displayName ?? member?.handle ?? "Haus member",
                avatarURL: resolvedAvatarURL(member?.avatarURL),
                isViewer: userID == members?.viewerUserID
            )
        }
        return nil
    }

    func authorPresentation(_ author: ChatAuthor) -> MessageAuthorPresentation? {
        switch author {
        case .agent(let agentID, let profile):
            let agent = agentsByID[agentID]
            return MessageAuthorPresentation(
                id: agentID,
                name: agent?.displayName ?? profile?.displayName ?? "Deleted Captain",
                avatarURL: resolvedAvatarURL(agent?.avatarURL ?? profile?.avatarURL),
                presence: agent.map { presence(availability(for: $0)) },
                kind: .captain,
                tint: agentTint(agentID: agentID)
            )
        case .human(let profile, let userID):
            let member = membersByID[userID]
            return MessageAuthorPresentation(
                id: userID,
                name: member?.displayName ?? profile?.displayName ?? "Haus member",
                avatarURL: resolvedAvatarURL(member?.avatarURL ?? profile?.avatarURL),
                isViewer: userID == members?.viewerUserID
            )
        case .system:
            return nil
        }
    }

    private var viewerAuthorPresentation: MessageAuthorPresentation {
        guard let directory = members,
              let viewer = membersByID[directory.viewerUserID]
        else {
            return MessageAuthorPresentation(id: "viewer", name: "You", avatarURL: nil, isViewer: true)
        }

        return MessageAuthorPresentation(
            id: viewer.userID,
            name: viewer.displayName ?? viewer.email ?? "You",
            avatarURL: resolvedAvatarURL(viewer.avatarURL),
            isViewer: true
        )
    }

}
