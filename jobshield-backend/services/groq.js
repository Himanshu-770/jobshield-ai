const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
const ENDPOINT = process.env.GROQ_CHAT_URL || "https://api.groq.com/openai/v1/chat/completions";

export function groqConfigured() {
  return Boolean(process.env.GROQ_API_KEY || process.env.GROQ_API_KEY_2);
}

function parseObject(content) {
  const value = String(content || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Groq returned invalid JSON");
  const parsed = JSON.parse(value.slice(start, end + 1));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Groq returned an invalid object");
  return parsed;
}

export async function callModel(messages, { maxTokens = 2048, json = true } = {}) {
  const keys = [process.env.GROQ_API_KEY, process.env.GROQ_API_KEY_2].filter(Boolean);
  if (!keys.length) throw new Error("Groq is not configured");
  const errors = [];
  for (const key of keys) {
    let retryWithLargerBudget = false;
    for (const budget of [maxTokens, Math.min(maxTokens * 2, 8192)]) {
      if (retryWithLargerBudget && budget === maxTokens) continue;
      retryWithLargerBudget = true;
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: MODEL, messages, max_completion_tokens: budget, reasoning_effort: "low", temperature: 0, ...(json ? { response_format: { type: "json_object" } } : {}) }),
          signal: AbortSignal.timeout(Number(process.env.GROQ_TIMEOUT_MS || 60000)),
        });
        if (response.status === 429 || response.status >= 500) {
          errors.push(`HTTP ${response.status}`);
          break;
        }
        if (!response.ok) {
          const detail = await response.json().catch(() => ({}));
          const failure = detail?.error?.failed_generation || detail?.error?.message || "";
          const needsMoreTokens = detail?.error?.code === "json_validate_failed" && /max completion tokens reached/i.test(failure);
          if (needsMoreTokens && budget < 8192) continue;
          throw new Error(`Groq returned HTTP ${response.status}: ${String(failure).slice(0, 180)}`);
        }
        const payload = await response.json();
        const choice = payload?.choices?.[0];
        if (choice?.finish_reason === "length" && budget < 8192) continue;
        const content = choice?.message?.content;
        return json ? parseObject(content) : String(content || "").trim();
      } catch (error) {
        if (/HTTP 4\d\d/.test(error.message)) throw error;
        errors.push(error.message || "request failed");
        break;
      }
    }
  }
  throw new Error(`Groq keys exhausted (${errors.join(", ")})`);
}
