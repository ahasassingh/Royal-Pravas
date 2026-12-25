export function paiseToInrInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : (paise / 100).toFixed(2);
}

/**
 * Parses an INR decimal string (max 2 decimals) into integer paise without
 * floating-point rounding drift. Returns null for empty string when allowNull.
 */
export function parseInrToPaise(
  raw: string,
  options?: { allowEmpty?: boolean },
): { ok: true; paise: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (options?.allowEmpty) return { ok: true, paise: null };
    return { ok: true, paise: 0 };
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return {
      ok: false,
      error: "Enter a valid non-negative INR amount (up to 2 decimal places).",
    };
  }
  const [wholePart, fracPart = ""] = trimmed.split(".");
  const whole = Number.parseInt(wholePart!, 10);
  const frac = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  const paise = whole * 100 + frac;
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return { ok: false, error: "Amount is out of valid range." };
  }
  return { ok: true, paise };
}

export function formatPaiseInr(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "—";
  const inr = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(inr);
}

export function formatPricingModelLabel(model: string | null | undefined): string {
  switch (model) {
    case "fixed_package":
      return "Fixed Package";
    case "per_day":
      return "Per Day";
    case "fixed_duration":
      return "Duration-Based";
    case "distance_based":
      return "Distance-Based";
    default:
      return "Not Configured";
  }
}
