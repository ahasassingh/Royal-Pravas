export type KnownEnquirySource =
  | "trip_planner"
  | "ai_planner"
  | "quick_enquiry";

export interface EnquirySourceMeta {
  key: KnownEnquirySource | "other";
  label: string;
  shortLabel: string;
  badgeTone: "navy" | "gold" | "teal" | "slate";
}

export function getEnquirySourceMeta(
  source: string | null | undefined,
): EnquirySourceMeta {
  const normalized = (source ?? "").trim().toLowerCase();
  if (normalized === "trip_planner") {
    return {
      key: "trip_planner",
      label: "Trip Planning Form",
      shortLabel: "Trip Form",
      badgeTone: "navy",
    };
  }
  if (normalized === "ai_planner") {
    return {
      key: "ai_planner",
      label: "AI Trip Planner",
      shortLabel: "AI Planner",
      badgeTone: "gold",
    };
  }
  if (normalized === "quick_enquiry") {
    return {
      key: "quick_enquiry",
      label: "Quick Enquiry",
      shortLabel: "Quick Enquiry",
      badgeTone: "teal",
    };
  }
  return {
    key: "other",
    label: "Other / Legacy Enquiry",
    shortLabel: "Other / Legacy",
    badgeTone: "slate",
  };
}
