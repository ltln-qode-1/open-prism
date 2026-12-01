// Fake OpenAI-compatible model for epic QA. Runs as the `fake-llm` service in compose.fleet.yaml,
// on the stack's internal network only. Plain node, no dependencies.
//
// Routes: POST /<scenario>/v1/chat/completions, scenario in {empty, accept, reject}.
// The reply is chosen from what the request carries, so the answer to the follow-up call proves
// the app passed the user's decision to the model.
const http = require("node:http");

const port = Number(process.env.FAKE_LLM_PORT || 8080);

const EDIT_ARGS = JSON.stringify({
  path: "main.tex",
  summary: "Mark the first line as edited",
  edits: [{ old: "Start writing here.", new: "Start writing here. Edited by the assistant." }],
});

function sse(delta, finish) {
  const chunk = (d, f) =>
    `data: ${JSON.stringify({
      id: "qa-1",
      object: "chat.completion.chunk",
      created: 1,
      model: "qa-model",
      choices: [{ index: 0, delta: d, finish_reason: f }],
      ...(f ? { usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 } } : {}),
    })}\n\n`;
  return chunk(delta, null) + chunk({}, finish) + "data: [DONE]\n\n";
}

const text = (content) => sse({ role: "assistant", content }, "stop");

const toolCall = () =>
  sse(
    {
      role: "assistant",
      tool_calls: [
        { index: 0, id: "call_1", type: "function", function: { name: "propose_edit", arguments: EDIT_ARGS } },
      ],
    },
    "tool_calls",
  );

const EMPTY_FILE_RESULT = "(the file is empty)";

const readCall = () =>
  sse(
    {
      role: "assistant",
      tool_calls: [
        {
          index: 0,
          id: "call_read",
          type: "function",
          function: { name: "read_file", arguments: JSON.stringify({ path: "main.tex" }) },
        },
      ],
    },
    "tool_calls",
  );

const contentOf = (message) => (typeof message.content === "string" ? message.content : JSON.stringify(message.content ?? ""));

function parseMessages(body) {
  try {
    const parsed = JSON.parse(body);
    return Array.isArray(parsed.messages) ? parsed.messages : [];
  } catch {
    return [];
  }
}

// The `empty` route reads main.tex first and only says it is empty once the request carries the
// result read_file returns for an empty file; a missing, failed or non-empty result never does.
function emptyReply(messages) {
  const last = messages[messages.length - 1];
  const emptyResult = (m) => m.role === "tool" && contentOf(m).includes(EMPTY_FILE_RESULT);
  if (!last) return text("No message.");
  if (last.role === "tool") {
    return emptyResult(last) ? text("The file is empty.") : text("I could not confirm the file is empty.");
  }
  if (contentOf(last).includes("And is it still empty?")) {
    return messages.some(emptyResult) ? text("Yes, it is still empty.") : text("I have not read the file.");
  }
  return readCall();
}

function reply(scenario, body) {
  if (scenario === "empty") return emptyReply(parseMessages(body));
  if (body.includes("The user accepted the edit to main.tex")) {
    return text("Understood: you accepted the edit to main.tex and it is applied.");
  }
  if (body.includes("The user rejected the edit to main.tex")) {
    return text("Understood: you rejected the edit to main.tex and it is unchanged.");
  }
  return toolCall();
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://stub");
    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }
    const m = /^\/(empty|accept|reject)\/v1\/chat\/completions$/.exec(url.pathname);
    if (req.method !== "POST" || !m) {
      res.writeHead(404, { "content-type": "text/plain" }).end("not found");
      return;
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      res.writeHead(200, { "content-type": "text/event-stream" }).end(reply(m[1], Buffer.concat(chunks).toString("utf8")));
    });
  })
  .listen(port, "0.0.0.0");
