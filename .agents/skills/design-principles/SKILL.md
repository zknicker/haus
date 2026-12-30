---
name: design-principles
description: "Use before Haus product or architecture tradeoffs about who can act, where people follow an answer, or how Agent work survives interruption."
---

# Choosing how Haus should work

Follow one request from the person who asks to the teammate who opens the chat tomorrow. What
can each of them see, trust and still do? When the options conflict, weigh these in order.

## 1. Protect the person who bears the cost

A channel belongs to no Project. Everyone on the Server can read it. Ordinary posts require
channel membership. A Claim can wait behind a membership change, so the Server checks both the
Captain acting and the one receiving it under the lock. If either left, the Server refuses the
new Claim and leaves the channel alone.

A [Decision](../../../apps/server/test/haus-channel-person-writes.test.ts) asks one person.
While it stays open, that Server member can answer it once even after leaving the channel.
An ordinary reply leaves the Decision open. Answering it doesn't rejoin the channel. When an answer races
a [withdrawal](../../../apps/server/test/haus-decisions.test.ts), only one can close it.

A command on someone's Computer may already have changed their files when the connection drops.
Haus retries unsettled deliveries, so an Agent can see a message more than once. An update can
interrupt a turn, but recovery never continues a turn the person stopped. A command whose
outcome is unknown never runs again. The Server records a late result separately.

## 2. Keep the answer where the person waits

A Captain carries one session across chats. People follow a particular conversation. When one
Captain asks another, the question lands in the second Captain's chat and the answer in the first's.
People can follow the links without getting pinged. The first Captain still owes the person an
answer where they asked. Only its `--done` answering that request there ends the wait. Progress
and [answers to later messages](../../../apps/server/test/channel-way-back-reads.test.ts) leave it open.

A turn can hear from two chats or two people. Guessing the origin of a channel post can send an
answer to the wrong person. In that case the Server leaves the link empty by default. An explicit
[`--from`](../../../apps/server/test/channel-post-cause.test.ts) names the request. The Server
refuses the post if the Captain can't see that message.

## 3. Save attention without erasing work

Archiving a channel hides it. History stays searchable and queued work survives. The next accepted
message brings it back. A teammate can find the earlier discussion without asking anyone to
reconstruct it.

Check the [terms](../../../CONTEXT.md) and [reasons for these choices](../../../docs/decisions.md)
before extending an analogy to another kind of chat.
