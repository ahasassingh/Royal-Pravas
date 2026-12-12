import { supabase } from "@/lib/supabase";

export { computeTripDurationLabel } from "@contracts/duration";

export const MAX_UPLOAD_SIZE_BYTES = 3 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function getAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.access_token) {
    return { Authorization: `Bearer ${session.access_token}` };
  }
  if (typeof window !== "undefined") {
    const mockToken = window.localStorage.getItem("mock_admin_token");
    if (mockToken) {
      return { Authorization: `Bearer ${mockToken}` };
    }
  }
  return {};
}

export async function uploadAdminImage(file: File): Promise<string> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Please select a JPG, PNG, or WebP image file.");
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error("Image must be between 1 byte and 3 MB.");
  }

  const formData = new FormData();
  formData.append("file", file);

  const headers = await getAuthHeaders();
  const response = await fetch("/api/admin/upload-image", {
    method: "POST",
    headers,
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    url?: string;
    error?: string;
  };
  if (!response.ok || !payload.url) {
    throw new Error(payload.error || "Image upload failed.");
  }
  return payload.url;
}
