import { fetchProviderModels, runProviderChat, streamProviderChat, supportsDeepSeekWebSearch, deepseekWebSearch } from "./providers.js";
import { VISION_TEST_IMAGE, VISION_TEST_PROMPT, classifyVisionResponse } from "./vision-test.js";

const ext = globalThis.browser ?? globalThis.chrome;

const SETTINGS_KEY = "lycheeSettings";
const SECRETS_KEY = "lycheeSecrets";

const DEMO_PROVIDER = {
  id: "demo",
  name: "Lychee Demo",
  baseUrl: "",
  format: "demo",
  local: false,
  selectedModel: "lychee-demo-vision",
  models: [
    { id: "lychee-demo-vision", label: "Lychee Demo Vision", vision: true, contextWindow: 32000 }
  ]
};

const DEMO_REPLY_TEXT =
  "（演示模式）我看到了当前页面的截图。\n\n" +
  "- 页面主路径是清楚的，但顶部信息的权重偏平均。\n" +
  "- 可以把主操作按钮的对比度再提高一级，并让次级操作更安静。\n" +
  "- 表单区域可以沿用 8pt 间距，卡片内边距再增加 4px。\n\n" +
  "配置真实模型后，我会基于你的实际页面给出更具体的建议。";

function titlePrompt(question, answer) {
  return [
    "请根据下面这段对话的第一轮问答，生成一个适合作为会话标题的短语。",
    "要求：",
    "- 使用与用户提问相同的语言",
    "- 突出具体主题、页面或任务，不要照抄原句",
    "- 6 到 18 个汉字为宜，最多 28 个字符",
    "- 只输出标题本身，不要引号、编号、Markdown 或解释",
    "",
    "用户提问：",
    String(question || "").trim().slice(0, 1600),
    "",
    "助手回答：",
    String(answer || "").trim().slice(0, 3000)
  ].join("\n");
}

function cleanGeneratedTitle(value) {
  const normalize = (line) => line
    .replace(/^(?:[-*•]|\d{1,2}[.)、])\s+/, "")
    .replace(/^#+\s*/, "")
    .replace(/^["'“”‘’《》「」【】\[\]()（）`*_~]+|["'“”‘’《》「」【】\[\]()（）`*_~]+$/g, "")
    .replace(/^(?:会话)?标题\s*[:：]\s*/i, "")
    .replace(/^title\s*[:：]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[。.!！?？,，;；:：]+$/g, "")
    .trim();
  const title = String(value || "")
    .split(/\r?\n/)
    .map((part) => normalize(part.trim()))
    .find(Boolean) || "";
  return [...title].slice(0, 28).join("").trim();
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkText(text) {
  const chunks = [];
  const size = text.length > 300 ? 18 : 12;
  for (let index = 0; index < text.length; index += size) {
    chunks.push(text.slice(index, index + size));
  }
  return chunks;
}

ext.runtime.onInstalled.addListener(async (details) => {
  try {
    const stored = await ext.storage.local.get(SETTINGS_KEY);
    if (!stored[SETTINGS_KEY]) {
      await ext.storage.local.set({
        [SETTINGS_KEY]: {
          activeProviderId: "demo",
          providers: { demo: DEMO_PROVIDER }
        },
        [SECRETS_KEY]: { providers: {} },
        lycheePrefs: {
          screenshotOn: true,
          autoCompress: true,
          threshold: 70,
          strategy: "摘要较早消息"
        }
      });
    }
  } catch {}
  if (details.reason === "install") {
    ext.runtime.openOptionsPage();
  }
});

ext.action.onClicked.addListener(async (tab) => {
  if (tab?.id == null) return;

  try {
    await ext.tabs.sendMessage(tab.id, { type: "LYCHEE_TOGGLE" });
    return;
  } catch {
    // The content script is not on this page yet.
  }

  try {
    await ext.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
    await ext.action.setBadgeText({ tabId: tab.id, text: "" });
  } catch (error) {
    console.warn("Lychee-Chat could not be injected:", error);
    await flashBadge(tab.id);
    try {
      await ext.action.setTitle({
        tabId: tab.id,
        title: "Lychee-Chat 无法在此页面打开，点击查看原因"
      });
      setTimeout(() => {
        ext.action.setTitle({ tabId: tab.id, title: "打开 Lychee-Chat" }).catch(() => {});
      }, 5000);
    } catch {}
    ext.windows.create({
      url: ext.runtime.getURL(
        `fallback.html?reason=${encodeURIComponent(error?.message || "注入失败")}&url=${encodeURIComponent(tab.url || "")}`
      ),
      type: "popup",
      width: 520,
      height: 640,
      focused: true
    }).catch(() => {});
  }
});

async function flashBadge(tabId) {
  try {
    await ext.action.setBadgeBackgroundColor({ tabId, color: "#d93025" });
    await ext.action.setBadgeText({ tabId, text: "!" });
    setTimeout(() => ext.action.setBadgeText({ tabId, text: "" }).catch(() => {}), 1800);
  } catch {}
}

function hostPatternFor(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error("Base URL 格式不正确");
  }
  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("Base URL 只支持 http/https");
  }
  return `${url.protocol}//${url.hostname}/*`;
}

async function assertHostPermission(baseUrl) {
  const pattern = hostPatternFor(baseUrl);
  const granted = await ext.permissions.contains({ origins: [pattern] });
  if (!granted) {
    throw new Error("扩展还没有访问该接口域名的权限，请在设置页保存并允许访问。");
  }
}

function providerNeedsApiKey(provider) {
  return provider.format !== "demo" && !provider.local && provider.format !== "ollama";
}

async function probeProviderEndpoint(provider) {
  const base = String(provider.baseUrl || "").trim().replace(/\/+$/, "");
  if (!base) throw new Error("请填写 Base URL");
  const endpoint = provider.format === "ollama"
    ? `${base.replace(/\/v1$/i, "")}/api/tags`
    : `${base}/models`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw new Error("连接测试超时，请检查网络或接口地址");
    throw new Error(`网络连接失败：${error.message || "未知错误"}`);
  } finally {
    clearTimeout(timer);
  }

  const status = Number(response.status) || 0;
  try { await response.body?.cancel(); } catch {}
  const authRequired = status === 401 || status === 403;
  const warning = !authRequired && !response.ok;
  let message = "接口可达";
  if (status >= 500) {
    message = `接口可达，但服务返回 HTTP ${status}`;
  } else if (status === 404 || status === 405) {
    message = `接口可达，但模型接口返回 HTTP ${status}，请检查 Base URL`;
  } else if (!response.ok && !authRequired) {
    message = `接口可达，但返回 HTTP ${status}`;
  }
  return { probe: true, reachable: true, status, authRequired, warning, message };
}

function sanitizeProviderDraft(input) {
  if (!input || typeof input !== "object") throw new Error("提供商配置无效");
  const format = ["openai", "anthropic", "gemini", "ollama", "demo"].includes(input.format)
    ? input.format
    : "openai";
  return {
    id: String(input.id || "custom").slice(0, 80),
    name: String(input.name || "").slice(0, 80),
    format,
    baseUrl: String(input.baseUrl || "").trim().slice(0, 2048),
    apiKey: String(input.apiKey || "").trim().slice(0, 500),
    local: Boolean(input.local)
  };
}

async function getActiveProvider() {
  const { lycheeSettings, lycheeSecrets } = await ext.storage.local.get([
    SETTINGS_KEY,
    SECRETS_KEY
  ]);
  const providerId = lycheeSettings?.activeProviderId;
  const provider = providerId ? lycheeSettings?.providers?.[providerId] : null;
  if (!provider) throw new Error("还没有配置模型，请先打开设置页完成配置。");
  return {
    ...provider,
    apiKey: lycheeSecrets?.providers?.[providerId]?.apiKey || ""
  };
}

async function getProviderById(providerId) {
  const { lycheeSettings, lycheeSecrets } = await ext.storage.local.get([
    SETTINGS_KEY,
    SECRETS_KEY
  ]);
  const id = String(providerId || "").trim();
  const provider = id ? lycheeSettings?.providers?.[id] : null;
  if (!provider) throw new Error("生成标题时找不到当前对话使用的提供商");
  return {
    ...provider,
    apiKey: lycheeSecrets?.providers?.[id]?.apiKey || ""
  };
}

function cleanDeepseekQuery(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:你(?:帮我|帮忙)?搜(?:一下|索)?|你查(?:一下)?|可以(?:帮我|帮忙)?搜(?:一下|索)?|请|麻烦|帮我|帮忙|给我|继续|重新|再搜一下|再搜索|再查一下|联网搜索|联网|搜索|搜一下|搜索一下|再)[\s：:，,、]*)+/i, "")
    .trim();
}

function isContinuationQuestion(text) {
  return /^(再试(一下|试)?|再搜(一下|索)?|重新搜(索)?|重试|继续|接着|再来(一次)?|重来|试试|试一下|再查(一下)?|换一个|换个角度)[\s。.!！?？]*$/i.test(text);
}

function deepseekSearchIntent(messages) {
  const userTexts = (Array.isArray(messages) ? messages : [])
    .filter((item) => item?.role === "user" && typeof item.text === "string")
    .map((item) => item.text.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!userTexts.length) return { query: "", question: "" };
  const latest = userTexts[userTexts.length - 1];
  let question = latest;
  let query = cleanDeepseekQuery(latest);
  if (!query || isContinuationQuestion(latest)) {
    for (let index = userTexts.length - 2; index >= 0; index -= 1) {
      const previousQuery = cleanDeepseekQuery(userTexts[index]);
      if (previousQuery) {
        question = userTexts[index];
        query = previousQuery;
        break;
      }
    }
  }
  if (!query) query = latest;
  return { query: query.slice(0, 128), question: question.slice(0, 128) };
}

async function getDeepSeekSearchProvider() {
  const stored = await ext.storage.local.get([SETTINGS_KEY, SECRETS_KEY]);
  const provider = stored[SETTINGS_KEY]?.providers?.deepseek;
  const apiKey = String(stored[SECRETS_KEY]?.providers?.deepseek?.apiKey || "").trim();
  if (!apiKey) {
    throw new Error("其他模型使用 DeepSeek 搜索前，请先在设置中配置 DeepSeek API Key。");
  }
  return {
    id: "deepseek",
    name: "DeepSeek 搜索",
    format: "openai",
    baseUrl: String(provider?.baseUrl || "https://api.deepseek.com").trim() || "https://api.deepseek.com",
    apiKey,
    local: false
  };
}

async function prepareChatRequest(message) {
  const provider = await getActiveProvider();
  if (provider.format === "demo") {
    return { provider, demo: true, model: provider.selectedModel };
  }
  await assertHostPermission(provider.baseUrl);
  if (!provider.selectedModel) throw new Error("还没有选择模型");
  const modelInfo = (provider.models || []).find((model) => model.id === provider.selectedModel);
  if (!modelInfo || modelInfo.vision !== true) {
    throw new Error("当前模型尚未确认支持视觉，请在设置中重新选择。");
  }
  if (!Array.isArray(message.messages) || !message.messages.length) {
    throw new Error("没有可发送的消息");
  }
  if (typeof message.screenshotDataUrl === "string" && message.screenshotDataUrl.length > 6_000_000) {
    throw new Error("截图过大，请降低截图质量后重试");
  }
  const attachments = Array.isArray(message.attachments) ? message.attachments.slice(0, 4) : [];
  for (const attachment of attachments) {
    if (typeof attachment !== "string" || !attachment.startsWith("data:image/")) {
      throw new Error("附件必须是图片 data URL");
    }
  }
  if (attachments.reduce((total, item) => total + item.length, 0) > 10_000_000) {
    throw new Error("附件总大小过大，请减少图片数量");
  }
  const contextSummary = typeof message.contextSummary === "string"
    ? message.contextSummary.trim().slice(0, 8000)
    : "";
  const wantsSearch = message.webSearch === true;
  const serverSearch = wantsSearch && supportsDeepSeekWebSearch(provider, provider.selectedModel);
  const externalSearch = wantsSearch && !serverSearch;
  const searchMode = serverSearch ? "server" : externalSearch ? "deepseek" : null;
  const searchIntent = externalSearch ? deepseekSearchIntent(message.messages) : { query: "", question: "" };
  const thinking = provider.id === "deepseek" && (provider.format || "openai") === "openai"
    ? message.thinking === true
    : null;
  return {
    provider,
    demo: false,
    model: provider.selectedModel,
    messages: message.messages,
    screenshotDataUrl: message.screenshotDataUrl || null,
    attachments,
    contextSummary,
    webSearch: Boolean(searchMode),
    searchMode,
    searchQuery: searchIntent.query,
    searchQuestion: searchIntent.question,
    thinking
  };
}

async function handleCapture(sender) {
  if (sender.tab?.windowId == null) throw new Error("无法确定当前标签页");
  const dataUrl = await ext.tabs.captureVisibleTab(sender.tab.windowId, {
    format: "jpeg",
    quality: 72
  });
  if (!dataUrl) throw new Error("没有拿到截图");
  return { dataUrl };
}

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "LYCHEE_CAPTURE") {
    handleCapture(sender)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "LYCHEE_OPEN_OPTIONS") {
    ext.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return;
  }

  if (message.type === "LYCHEE_FETCH_MODELS") {
    (async () => {
      const provider = sanitizeProviderDraft(message.provider);
      if (provider.format === "demo") {
        return { models: [{ id: "lychee-demo-vision", label: "Lychee Demo Vision", vision: true, contextWindow: 32000 }] };
      }
      await assertHostPermission(provider.baseUrl);
      const models = await fetchProviderModels(provider);
      return { models };
    })()
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "LYCHEE_TEST_VISION") {
    (async () => {
      const provider = sanitizeProviderDraft(message.provider);
      if (provider.format === "demo") return { vision: true, skipped: true };
      await assertHostPermission(provider.baseUrl);
      const model = String(message.model || "").trim();
      if (!model) throw new Error("缺少模型 ID");
      if (providerNeedsApiKey(provider) && !provider.apiKey) {
        return { vision: null, skipped: true };
      }
      const thinking = provider.id === "deepseek" && provider.format === "openai" ? false : null;
      try {
        const text = await runProviderChat({
          provider,
          model,
          messages: [{ role: "user", text: VISION_TEST_PROMPT }],
          screenshotDataUrl: VISION_TEST_IMAGE,
          maxTokens: 64,
          thinking,
          timeoutMs: 25000
        });
        return { ...classifyVisionResponse(text), reply: String(text).slice(0, 160) };
      } catch (error) {
        const detail = error.message || String(error);
        const imageRelated = /(image|图片|图像|vision|multimodal|modality|content[\s-]?type|媒体|附件)/i.test(detail);
        return {
          vision: imageRelated ? false : null,
          reason: imageRelated ? "image-rejected" : "error",
          error: detail.slice(0, 300)
        };
      }
    })()
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
    return true;
  }

  if (message.type === "LYCHEE_GENERATE_TITLE") {
    (async () => {
      const question = String(message.question || "").trim();
      const answer = String(message.answer || "").trim();
      if (!question || !answer) return { title: "" };
      const provider = await getProviderById(message.providerId);
      const model = String(message.model || provider.selectedModel || "").trim();
      if (!model || provider.format === "demo") return { title: "" };
      await assertHostPermission(provider.baseUrl);
      const text = await runProviderChat({
        provider,
        model,
        messages: [{ role: "user", text: titlePrompt(question, answer) }],
        maxTokens: 512,
        thinking: provider.id === "deepseek" && (provider.format || "openai") === "openai" ? false : null,
        timeoutMs: 20000
      });
      return { title: cleanGeneratedTitle(text) };
    })()
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
    return true;
  }

  if (message.type === "LYCHEE_TEST_PROVIDER") {
    (async () => {
      const provider = sanitizeProviderDraft(message.provider);
      if (provider.format === "demo") return { text: "演示模式可用" };
      await assertHostPermission(provider.baseUrl);
      const model = String(message.model || "").trim();
      const hasKey = Boolean(provider.apiKey);
      if (message.probeOnly || !model || (providerNeedsApiKey(provider) && !hasKey)) {
        return probeProviderEndpoint(provider);
      }
      const text = await runProviderChat({
        provider,
        model,
        messages: [{ role: "user", text: "请只回复 OK" }],
        maxTokens: 16
      });
      return { text: String(text).slice(0, 200) };
    })()
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "LYCHEE_SEND_CHAT") {
    (async () => {
      const prepared = await prepareChatRequest(message);
      if (prepared.demo) {
        await delay(650);
        return {
          text: DEMO_REPLY_TEXT,
          model: prepared.provider.selectedModel,
          providerName: prepared.provider.name || "Lychee Demo"
        };
      }
      let searchContext = "";
      if (prepared.searchMode === "deepseek") {
        const searchProvider = await getDeepSeekSearchProvider();
        await assertHostPermission(searchProvider.baseUrl);
        const search = await deepseekWebSearch(searchProvider, prepared.searchQuery, prepared.searchQuestion);
        searchContext = search.context;
      }
      const text = await runProviderChat({
        provider: prepared.provider,
        model: prepared.model,
        messages: prepared.messages,
        screenshotDataUrl: prepared.screenshotDataUrl,
        attachments: prepared.attachments,
        maxTokens: 4096,
        contextSummary: prepared.contextSummary,
        webSearch: prepared.searchMode === "server",
        searchContext,
        thinking: prepared.thinking
      });
      return {
        text,
        model: prepared.model,
        providerName: prepared.provider.name || ""
      };
    })()
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
    return true;
  }
});

ext.runtime.onConnect.addListener((port) => {
  if (port.name !== "lychee-chat-stream") return;
  let controller = null;
  let started = false;
  let closed = false;

  const post = (message) => {
    if (closed) return;
    try {
      port.postMessage(message);
    } catch {}
  };

  port.onDisconnect.addListener(() => {
    closed = true;
    controller?.abort();
  });

  port.onMessage.addListener(async (message) => {
    if (closed || !message || typeof message.type !== "string") return;
    if (message.type === "abort") {
      controller?.abort();
      return;
    }
    if (message.type !== "start" || started) return;
    started = true;
    controller = new AbortController();

    try {
      const prepared = await prepareChatRequest(message);
      if (prepared.demo) {
        for (const chunk of chunkText(DEMO_REPLY_TEXT)) {
          if (closed || controller.signal.aborted) {
            throw new DOMException("Aborted", "AbortError");
          }
          await delay(28);
          post({ type: "delta", text: chunk });
        }
        post({ type: "done", text: DEMO_REPLY_TEXT });
      } else {
        let searchContext = "";
        if (prepared.searchMode === "deepseek") {
          const searchProvider = await getDeepSeekSearchProvider();
          await assertHostPermission(searchProvider.baseUrl);
          post({ type: "search-start" });
          const search = await deepseekWebSearch(searchProvider, prepared.searchQuery, prepared.searchQuestion);
          if (closed || controller.signal.aborted) {
            throw new DOMException("Aborted", "AbortError");
          }
          post({ type: "sources", sources: search.sources });
          searchContext = search.context;
        }
        if (prepared.thinking) post({ type: "thinking-start" });
        const text = await streamProviderChat({
          provider: prepared.provider,
          model: prepared.model,
          messages: prepared.messages,
          screenshotDataUrl: prepared.screenshotDataUrl,
          attachments: prepared.attachments,
          contextSummary: prepared.contextSummary,
          webSearch: prepared.searchMode === "server",
          searchContext,
          thinking: prepared.thinking,
          maxTokens: 4096,
          signal: controller.signal,
          onDelta: (delta) => post({ type: "delta", text: delta }),
          onReasoningDelta: (delta) => post({ type: "reasoning", text: delta }),
          onSources: (sources) => post({ type: "sources", sources }),
          onServerToolCalls: (calls) => post({ type: "tool-calls", calls }),
          onSearchStart: () => post({ type: "search-start" })
        });
        post({ type: "done", text });
      }
    } catch (error) {
      if (!closed) {
        if (controller.signal.aborted || error.name === "AbortError") {
          post({ type: "aborted" });
        } else {
          post({ type: "error", error: error.message || String(error) });
        }
      }
    } finally {
      setTimeout(() => {
        if (!closed) {
          try {
            port.disconnect();
          } catch {}
        }
      }, 200);
    }
  });
});
