import en from "./messages/en.json";
import es from "./messages/es.json";
import fr from "./messages/fr.json";
import { DEFAULT_LOCALE, type SupportedLocale } from "./locales";

export type MessageParams = Record<string, string | number>;

type MessageTree = string | { [key: string]: MessageTree };

const CATALOG: Record<SupportedLocale, MessageTree> = { en, es, fr };

function resolvePath(tree: MessageTree, key: string): string | undefined {
  const parts = key.split(".");
  let node: MessageTree = tree;
  for (const part of parts) {
    if (typeof node === "string") return undefined;
    node = node[part] ?? "";
    if (node === undefined || node === "") return undefined;
  }
  return typeof node === "string" ? node : undefined;
}

function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = params[name];
    return value === undefined ? `{{${name}}}` : String(value);
  });
}

export type Translator = (key: string, params?: MessageParams) => string;

export function createTranslator(locale: SupportedLocale): Translator {
  const primary = CATALOG[locale];
  const fallback = CATALOG[DEFAULT_LOCALE];

  return (key: string, params?: MessageParams) => {
    const text = resolvePath(primary, key) ?? resolvePath(fallback, key) ?? key;
    return interpolate(text, params);
  };
}
