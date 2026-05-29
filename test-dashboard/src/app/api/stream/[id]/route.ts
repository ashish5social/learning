import { NextRequest } from "next/server";
import { runEmitters } from "@/lib/runner";
import { RUNS_DIR } from "@/lib/paths";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const runId = params.id;

  // If run is already done, stream the log file directly
  const logPath = path.join(RUNS_DIR, runId, "output.log");

  const encoder = new TextEncoder();

  function sseMsg(data: string): Uint8Array {
    // Escape newlines inside the data field
    const escaped = data.replace(/\n/g, "\\n").replace(/\r/g, "");
    return encoder.encode(`data: ${escaped}\n\n`);
  }

  const stream = new ReadableStream({
    start(controller) {
      const emitter = runEmitters.get(runId);

      if (!emitter) {
        // Run is done — replay the log file
        if (fs.existsSync(logPath)) {
          const content = fs.readFileSync(logPath, "utf-8");
          // Send in chunks
          const lines = content.split("\n");
          for (const line of lines) {
            controller.enqueue(sseMsg(line + "\n"));
          }
        }
        controller.enqueue(encoder.encode(`data: __DONE__\n\n`));
        controller.close();
        return;
      }

      // If a partial log file exists, replay it first
      if (fs.existsSync(logPath)) {
        const existing = fs.readFileSync(logPath, "utf-8");
        if (existing) {
          controller.enqueue(sseMsg(existing));
        }
      }

      const onLog = (text: string) => {
        try {
          controller.enqueue(sseMsg(text));
        } catch {}
      };

      const onDone = () => {
        try {
          controller.enqueue(encoder.encode(`data: __DONE__\n\n`));
          controller.close();
        } catch {}
        emitter.off("log", onLog);
        emitter.off("done", onDone);
      };

      emitter.on("log", onLog);
      emitter.on("done", onDone);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type":  "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection":    "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
