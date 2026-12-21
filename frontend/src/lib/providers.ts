export interface CloudModel {
  id: string;
  label: string;
}

export interface CloudProvider {
  id: string;
  name: string;
  description: string;
  baseUrl: string;
  icon: string;
  envKey: string;
  models: CloudModel[];
}

const ICON_CDN = "https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons";

export const CLOUD_PROVIDERS: CloudProvider[] = [
  {
    id: "zhipu",
    name: "智谱 AI",
    description: "GLM 系列",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4/",
    icon: `${ICON_CDN}/zhipu-color.svg`,
    envKey: "ZHIPU_API_KEY",
    models: [
      { id: "glm-5.3-flash", label: "GLM-5.3 Flash" },
      { id: "glm-5.3", label: "GLM-5.3" },
      { id: "glm-4-flash", label: "GLM-4 Flash（兼容）" },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    description: "DeepSeek V4 系列",
    baseUrl: "https://api.deepseek.com/v1",
    icon: `${ICON_CDN}/deepseek-color.svg`,
    envKey: "DEEPSEEK_API_KEY",
    models: [
      { id: "deepseek-v4-flash", label: "DeepSeek V4 Flash" },
      { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT 系列",
    baseUrl: "https://api.openai.com/v1",
    icon: `${ICON_CDN}/openai.svg`,
    envKey: "OPENAI_API_KEY",
    models: [
      { id: "gpt-5", label: "GPT-5" },
      { id: "gpt-5-mini", label: "GPT-5 mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "gpt-4o-mini", label: "GPT-4o mini" },
    ],
  },
  {
    id: "qwen",
    name: "通义千问",
    description: "Qwen 系列",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    icon: `${ICON_CDN}/qwen-color.svg`,
    envKey: "DASHSCOPE_API_KEY",
    models: [
      { id: "qwen3.7-max", label: "Qwen 3.7 Max" },
      { id: "qwen3.7-plus", label: "Qwen 3.7 Plus" },
      { id: "qwen-plus", label: "Qwen Plus" },
      { id: "qwen-max", label: "Qwen Max" },
    ],
  },
  {
    id: "moonshot",
    name: "Kimi",
    description: "Moonshot K 系列",
    baseUrl: "https://api.moonshot.cn/v1",
    icon: `${ICON_CDN}/moonshot.svg`,
    envKey: "MOONSHOT_API_KEY",
    models: [
      { id: "kimi-k3.1-pro", label: "Kimi K3.1 Pro" },
      { id: "kimi-k3.1-pro-highspeed", label: "Kimi K3.1 Pro 高速版" },
      { id: "kimi-k3", label: "Kimi K3" },
    ],
  },
];

export function findProvider(providerId: string | null | undefined): CloudProvider {
  return CLOUD_PROVIDERS.find((provider) => provider.id === providerId) ?? CLOUD_PROVIDERS[0];
}

export function modelOptionsFor(
  provider: CloudProvider,
  currentModel: string,
): Array<{ value: string; label: string }> {
  const options = provider.models.map((model) => ({
    value: model.id,
    label: model.label,
  }));
  if (currentModel && !provider.models.some((model) => model.id === currentModel)) {
    options.push({ value: currentModel, label: `${currentModel}（当前）` });
  }
  return options;
}
