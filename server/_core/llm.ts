
export type Role = "system" | "user" | "assistant" | "tool" | "function";

export type TextContent = {
  type: "text";
  text: string;
};

export type ImageContent = {
  type: "image_url";
  image_url: {
    url: string;
    detail?: "auto" | "low" | "high";
  };
};

export type FileContent = {
  type: "file_url";
  file_url: {
    url: string;
    mime_type?: "audio/mpeg" | "audio/wav" | "application/pdf" | "audio/mp4" | "video/mp4" ;
  };
};

export type MessageContent = string | TextContent | ImageContent | FileContent;

export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type Tool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export type ToolChoicePrimitive = "none" | "auto" | "required";
export type ToolChoiceByName = { name: string };
export type ToolChoiceExplicit = {
  type: "function";
  function: {
    name: string;
  };
};

export type ToolChoice =
  | ToolChoicePrimitive
  | ToolChoiceByName
  | ToolChoiceExplicit;

export type InvokeParams = {
  messages: Message[];
  tools?: Tool[];
  toolChoice?: ToolChoice;
  tool_choice?: ToolChoice;
  maxTokens?: number;
  max_tokens?: number;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
  model?: string;
  thinking?: Record<string, unknown>;
  reasoning?: Record<string, unknown>;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type InvokeResult = {
  id: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: Role;
      content: string | Array<TextContent | ImageContent | FileContent>;
      tool_calls?: ToolCall[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export type JsonSchema = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

export type OutputSchema = JsonSchema;

export type ResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: JsonSchema };

import { getCfEnv } from "./cfEnv";

/**
 * الذكاء الاصطناعي عبر Cloudflare Workers AI (حصة يومية مجانية).
 * يعيد استجابة بشكل OpenAI حتى يبقى الكود المستهلك كما هو.
 * إذا لم يُربط Workers AI يرمي خطأً واضحاً تعرضه الواجهة للمستخدم.
 */
const DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function textOf(content: Message["content"]): string {
  const parts = Array.isArray(content) ? content : [content];
  return parts
    .map(part => (typeof part === "string" ? part : part.type === "text" ? part.text : ""))
    .filter(Boolean)
    .join("\n");
}

export function isAiAvailable(): boolean {
  return Boolean(getCfEnv()?.AI);
}

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  const ai = getCfEnv()?.AI;
  if (!ai) throw new Error("ميزة الذكاء الاصطناعي غير مفعّلة على هذا الخادم");
  const format = params.responseFormat ?? params.response_format;
  const schema = params.outputSchema ?? params.output_schema;
  const messages = params.messages
    .filter(m => m.role === "system" || m.role === "user" || m.role === "assistant")
    .map(m => ({ role: m.role as "system" | "user" | "assistant", content: textOf(m.content) }));
  if ((format && format.type !== "text") || schema) {
    messages.unshift({ role: "system", content: "أجب بكائن JSON صالح فقط، بلا أي نص قبله أو بعده." });
  }
  const model = (params.model?.startsWith("@cf/") ? params.model : null) ?? getCfEnv()?.AI_MODEL ?? DEFAULT_MODEL;
  const output = (await ai.run(model, {
    messages,
    max_tokens: params.maxTokens ?? params.max_tokens ?? 1024,
  })) as { response?: string | object };
  const raw = output?.response;
  let content = typeof raw === "string" ? raw : JSON.stringify(raw ?? "");
  if ((format && format.type !== "text") || schema) {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) content = match[0];
  }
  return {
    id: crypto.randomUUID(),
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message: { role: "assistant", content: content.trim() }, finish_reason: "stop" }],
  };
}
