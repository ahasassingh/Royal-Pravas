import { useState } from "react";
import { Image as ImageIcon, AlertTriangle } from "lucide-react";
import { isValidImageUrl, PRESET_LOCAL_IMAGES } from "./utils";

interface ImageUrlFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  showPresets?: boolean;
}

export default function ImageUrlField({
  label,
  value,
  onChange,
  placeholder = "/images/goa.jpg or https://...",
  showPresets = false,
}: ImageUrlFieldProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const valid = isValidImageUrl(value);

  return (
    <div className="space-y-2">
      <label className="block text-sm text-[#CED0CE]">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => {
          setImgFailed(false);
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] text-sm focus:outline-none focus:border-[#FFD60A]"
      />
      {!valid && (
        <p className="text-xs text-red-400 flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Base64 data URLs are not allowed. Use an HTTPS URL or a `/images/...` path.
        </p>
      )}
      {showPresets && (
        <div className="flex flex-wrap gap-1.5">
          {PRESET_LOCAL_IMAGES.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setImgFailed(false);
                onChange(preset);
              }}
              className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                value === preset
                  ? "border-[#FFD60A] bg-[#FFD60A]/15 text-[#FFD60A]"
                  : "border-[#F7FFF7]/10 text-[#CED0CE]/75 hover:border-[#F7FFF7]/30"
              }`}
            >
              {preset.replace("/images/", "")}
            </button>
          ))}
        </div>
      )}
      {value.trim() && valid && (
        <div className="flex items-center gap-3 p-2 rounded-xl bg-[#001233]/40 border border-[#F7FFF7]/10">
          {!imgFailed ? (
            <img
              src={value.trim()}
              alt={label}
              onError={() => setImgFailed(true)}
              className="w-16 h-12 object-cover rounded-lg border border-[#F7FFF7]/10 shrink-0"
            />
          ) : (
            <div className="w-16 h-12 rounded-lg bg-[#2B2D42]/60 flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5 text-[#CED0CE]/50" />
            </div>
          )}
          <span className="text-xs text-[#CED0CE]/70 truncate">
            {imgFailed ? "Preview unavailable — verify image URL/path" : value.trim()}
          </span>
        </div>
      )}
    </div>
  );
}
