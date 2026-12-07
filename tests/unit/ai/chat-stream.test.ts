import { describe, expect, it } from "vitest";

import { parseChatStream, readApiErrorMessage, type ChatStreamEvent } from "@/lib/ai/chat-stream";

/** Build a byte stream that delivers `chunks` exactly as given. */
function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<ChatStreamEvent[]> {
  const events: ChatStreamEvent[] = [];
  for await (const event of parseChatStream(stream)) {
    events.push(event);
  }
  return events;
}

describe("parseChatStream", () => {
  it("parses several events delivered in one chunk", async () => {
    const events = await collect(
      streamOf([
        'data: {"type":"delta","content":"Hel"}\n\ndata: {"type":"delta","content":"lo"}\n\n',
      ])
    );
    expect(events).toEqual([
      { type: "delta", content: "Hel" },
      { type: "delta", content: "lo" },
    ]);
  });

  it("reassembles an event split across chunks instead of dropping it", async () => {
    const events = await collect(
      streamOf(['data: {"type":"del', 'ta","content":"Hi"}\n', "\n", 'data: {"type":"done","result":{"text":"Hi"}}\n\n'])
    );
    expect(events).toEqual([
      { type: "delta", content: "Hi" },
      { type: "done", result: { text: "Hi" } },
    ]);
  });

  it("delivers a trailing event without the final blank line", async () => {
    const events = await collect(streamOf(['data: {"type":"delta","content":"x"}']));
    expect(events).toEqual([{ type: "delta", content: "x" }]);
  });

  it("ignores malformed and unknown events", async () => {
    const events = await collect(
      streamOf(["data: not-json\n\n", 'data: {"type":"ping"}\n\n', ": comment\n\n"])
    );
    expect(events).toEqual([]);
  });

  it("throws the server's safe message on an error event", async () => {
    await expect(
      collect(streamOf(['data: {"type":"error","message":"Provider timed out"}\n\n']))
    ).rejects.toThrow("Provider timed out");
  });
});

describe("readApiErrorMessage", () => {
  it("returns the envelope message", async () => {
    const res = new Response(
      JSON.stringify({ success: false, error: { code: "X", message: "Nope" } }),
      { status: 400 }
    );
    await expect(readApiErrorMessage(res)).resolves.toBe("Nope");
  });

  it("falls back to a generic message for non-JSON bodies", async () => {
    const res = new Response("<html>oops</html>", { status: 502 });
    await expect(readApiErrorMessage(res)).resolves.toMatch(/HTTP 502/);
  });
});
