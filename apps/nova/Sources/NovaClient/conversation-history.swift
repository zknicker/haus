extension Conversation {
    package func followMessages(in chatID: String, atEnd: Bool) {
        if self.chatID == chatID { transcript.followingLatest = atEnd }
    }

    package func loadEarlierMessages() { transcript.loadMore(.older) }
    package func loadLaterMessages() { transcript.loadMore(.newer) }
}
