import { useEffect } from "react";

interface PageMetaOptions {
  title: string;
  description: string;
}

/**
 * Sets document.title and <meta name="description"> for client-side routes.
 */
export function usePageMeta({ title, description }: PageMetaOptions) {
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = title;
    let meta = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = description;
  }, [title, description]);
}
