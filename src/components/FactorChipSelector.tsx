"use client";

interface FactorChipSelectorProps {
  label: string;
  chips: string[];
  selected: string[];
  customValue: string;
  placeholder: string;
  customInputLabel: string;
  tone: "navy" | "red";
  onToggle: (item: string) => void;
  onCustomChange: (value: string) => void;
}

export function FactorChipSelector({
  label,
  chips,
  selected,
  customValue,
  placeholder,
  customInputLabel,
  tone,
  onToggle,
  onCustomChange,
}: FactorChipSelectorProps) {
  const activeClass =
    tone === "red"
      ? "border-[#DC2626] bg-[#DC2626] text-white"
      : "border-[#123B43] bg-[#123B43] text-white";
  const hoverClass =
    tone === "red" ? "hover:border-[#DC2626]" : "hover:border-[#087E83]";

  return (
    <div>
      <span className="block font-semibold text-[#19343A]">{label}</span>
      <div className="mt-1.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
        {chips.map((item) => {
          const active = selected.includes(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => onToggle(item)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? activeClass
                  : `border-[#123B43]/20 bg-[#F5F8F7] text-[#19343A] ${hoverClass}`
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>
      <input
        aria-label={customInputLabel}
        value={customValue}
        onChange={(e) => onCustomChange(e.target.value)}
        placeholder={placeholder}
        className="mt-2 w-full rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3 py-2 text-xs text-[#19343A]"
      />
    </div>
  );
}
