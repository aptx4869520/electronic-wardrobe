import { describe, expect, it } from "vitest";
import type { InboxItem, SocialInbox } from "@/features/friends/actions/friends";
import { decideNotice } from "@/features/friends/inbox-notice";

const item = (id: string, kind: InboxItem["kind"], name: string): InboxItem => ({ id, kind, name, avatarUrl: null, characterUrl: null });

const inbox: SocialInbox = {
  requests: [item("request:2", "request", "Mina"), item("request:1", "request", "Ben")],
  suggestions: [item("suggestion:9", "suggestion", "Cai")],
};

describe("decideNotice (ADR 0093)", () => {
  it("takes what is already waiting as known the first time, without a notice", () => {
    expect(decideNotice(inbox, null, false)).toEqual({ notice: null, seen: ["request:2", "request:1", "suggestion:9"] });
  });

  it("announces the newest unseen item, requests first, and counts the rest", () => {
    const decision = decideNotice(inbox, ["request:1"], false);
    expect(decision.notice).toEqual({ item: inbox.requests[0], others: 1 });
    expect(decision.seen).toEqual(["request:2", "request:1", "suggestion:9"]);
  });

  it("announces nothing when everything was seen, and forgets answered items", () => {
    const decision = decideNotice({ requests: [inbox.requests[1]], suggestions: [] }, ["request:2", "request:1"], false);
    expect(decision).toEqual({ notice: null, seen: ["request:1"] });
  });

  it("stays quiet on the friends page but marks everything as seen", () => {
    expect(decideNotice(inbox, [], true)).toEqual({ notice: null, seen: ["request:2", "request:1", "suggestion:9"] });
  });
});
