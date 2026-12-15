import { z } from "zod";
import { UnifiedOfferSchema } from "../schemas/unified/unified-offer.schema.ts";
import type { NormalizeOptions } from "./normalizer.types.ts";
import type { UnifiedOffer, UnifiedSalary } from "../schemas/unified/unified-offer.schema.types.ts";

const namedEntities = new Map([
  ["amp", "&"],
  ["apos", "'"],
  ["bull", "•"],
  ["copy", "©"],
  ["gt", ">"],
  ["hellip", "…"],
  ["ldquo", "“"],
  ["lsquo", "‘"],
  ["lt", "<"],
  ["mdash", "—"],
  ["nbsp", " "],
  ["ndash", "–"],
  ["quot", '"'],
  ["rdquo", "”"],
  ["reg", "®"],
  ["rsquo", "’"],
  ["trade", "™"],
]);

const blockTags = new Set([
  "address", "article", "aside", "blockquote", "div", "footer", "h1", "h2", "h3",
  "h4", "h5", "h6", "header", "hr", "main", "ol", "p", "pre", "section", "ul",
]);

const timestampSchema = z.iso.datetime({ offset: true });
const companyLogoUrlSchema = z.url({ protocol: /^https?$/ });

type MonthlySalary = Pick<UnifiedOffer, "salaryMonthlyMin" | "salaryMonthlyMax" | "salaryCurrency">;

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]*);/gi, (entity: string, value: string) => {
    if (!value.startsWith("#")) {
      return namedEntities.get(value.toLowerCase()) ?? entity;
    }

    const isHex = value[1]?.toLowerCase() === "x";
    const codePoint = Number.parseInt(value.slice(isHex ? 2 : 1), isHex ? 16 : 10);
    if (codePoint === 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      return "\ufffd";
    }
    return String.fromCodePoint(codePoint);
  });
}

export function htmlToPlainText(html: string): string {
  const withoutHiddenContent = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<(script|style)(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "");

  const text = withoutHiddenContent.replace(
    /<\/?([a-z][\w:-]*)(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,
    (tag: string, name: string) => {
      const lowerName = name.toLowerCase();
      if (lowerName === "li") {
        return tag.startsWith("</") ? "\n" : "\n• ";
      }
      if (lowerName === "br" || lowerName === "tr") {
        return "\n";
      }
      if (lowerName === "td" || lowerName === "th") {
        return " ";
      }
      return blockTags.has(lowerName) ? "\n\n" : "";
    },
  );

  return decodeHtmlEntities(text)
    .split(/\r\n?|\n/)
    .map((line) => line.replace(/[^\S\r\n]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function toUtcIso(value: string | null | undefined): string | null {
  if (value == null) {
    return null;
  }
  if (!timestampSchema.safeParse(value).success) {
    throw new RangeError("Expected an ISO timestamp with a UTC designator or offset.");
  }
  return new Date(value).toISOString();
}

export function calculateMonthlySalary(salary: UnifiedSalary | null): MonthlySalary {
  if (salary === null || (salary.min === null && salary.max === null)) {
    return { salaryMonthlyMin: null, salaryMonthlyMax: null, salaryCurrency: null };
  }

  const factors = { HOUR: 168, DAY: 21, MONTH: 1 };
  const monthlyBound = (value: number | null): number | null => {
    if (value === null) {
      return null;
    }
    return Math.round(salary.period === "YEAR" ? value / 12 : value * factors[salary.period]);
  };

  return {
    salaryMonthlyMin: monthlyBound(salary.min),
    salaryMonthlyMax: monthlyBound(salary.max),
    salaryCurrency: salary.currency,
  };
}

export function sanitizeCompanyLogoUrl(value: unknown): string | null {
  const url = typeof value === "string" ? value.trim() : "";
  if (!/^https?:\/\/[^/?#\\\s][^\\\s]*$/i.test(url)) {
    return null;
  }
  return companyLogoUrlSchema.safeParse(url).data ?? null;
}

export function normalizeCurrency(value: string): string {
  const currency = value.trim().toUpperCase();
  return currency === "ZŁ" ? "PLN" : currency;
}

export function cleanStringArray(values: readonly (string | null | undefined)[]): string[] {
  return [...new Set(values.map((value) => value?.trim() ?? "").filter(Boolean))];
}

/** Drop undefined properties from a shallow copy while preserving explicit nulls. */
export function omitUndefined<T extends object>(record: T): Partial<T> {
  const result: Partial<T> = { ...record };
  for (const key in result) {
    if (Object.hasOwn(result, key) && result[key] === undefined) {
      delete result[key];
    }
  }
  return result;
}

export function parseNormalizedOffer(value: unknown): UnifiedOffer {
  const parsed = UnifiedOfferSchema.safeParse(value);
  if (!parsed.success) {
    throw parsed.error;
  }
  return parsed.data;
}

export function normalizeBatch<T>(
  source: UnifiedOffer["source"],
  offers: readonly T[],
  getId: (offer: T) => string,
  normalize: (offer: T, options: NormalizeOptions) => UnifiedOffer,
  options?: NormalizeOptions,
): UnifiedOffer[] {
  const scrapedAt = options?.scrapedAt ?? new Date().toISOString();
  const normalized: UnifiedOffer[] = [];
  for (const offer of offers) {
    try {
      normalized.push(normalize(offer, { scrapedAt }));
    } catch (error) {
      const summary = error instanceof z.ZodError
        ? error.issues.map(({ path, code }) => `${path.join(".") || "offer"} (${code})`).join(", ")
        : error instanceof Error ? error.message : "Normalization failed.";
      console.warn(`[${source}] Skipped ${getId(offer)}: ${summary}`);
    }
  }
  return normalized;
}
