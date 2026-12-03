import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe("worker runtime bridge", () => {
  it("forwards message events through the protocol and posts typed responses", async () => {
    let listener: ((event: MessageEvent<unknown>) => void) | undefined;
    const postMessage = vi.fn();
    vi.stubGlobal("addEventListener", (_type: string, next: typeof listener) => {
      listener = next;
    });
    vi.stubGlobal("postMessage", postMessage);

    await import("./runtime");
    listener?.({ data: null } as MessageEvent<unknown>);

    expect(postMessage).toHaveBeenCalledWith({
      protocolVersion: "1",
      requestId: "unknown",
      type: "failure",
      code: "INVALID_REQUEST",
      message: "Unsupported or malformed worker request.",
    });
  });
});
