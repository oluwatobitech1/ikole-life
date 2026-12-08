import { AVATAR_LABELS, AVATAR_OPTIONS, DEFAULT_AVATAR, type Avatar } from "@ikole/shared";
import { Button } from "./ui";

export function AvatarPreview({ avatar, size = 160 }: { avatar: Avatar; size?: number }) {
  const { skin, hair, hairColor, outfit, outfitStyle, accessory } = avatar;
  const label = `Avatar: ${AVATAR_LABELS[hair]} hair, ${AVATAR_LABELS[outfitStyle].toLowerCase()}${accessory === "none" ? "" : `, ${AVATAR_LABELS[accessory].toLowerCase()}`}`;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label} className="rounded-panel bg-indigo-soft">
      {hair === "afro" && <circle cx="60" cy="44" r="34" fill={hairColor} />}
      {hair === "braids" && <path d="M30 45Q30 15 60 15T90 45V88H80V45H40V88H30Z" fill={hairColor} />}
      {/* A long tunic reaches lower and is wider than a tee. */}
      <path d={outfitStyle === "tunic" ? "M14 120Q16 78 60 78T106 120Z" : "M22 120Q22 80 60 80T98 120Z"} fill={outfit} />
      {outfitStyle === "tunic" && <path d="M60 80V120" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />}
      <rect x="52" y="64" width="16" height="22" rx="7" fill={skin} />
      {accessory === "scarf" && <path d="M44 78Q60 90 76 78L78 88Q60 98 42 88Z" fill="#d99a2b" stroke="#fff" strokeOpacity=".6" />}
      <circle cx="60" cy="48" r="24" fill={skin} />
      {(hair === "short" || hair === "braids") && <path d="M36 46Q36 22 60 22T84 46Q72 32 60 34T36 46Z" fill={hairColor} />}
      {hair === "wrap" && <path d="M34 42Q30 8 66 12Q94 16 86 42Q60 28 34 42Z" fill={outfit} stroke="#fff" strokeWidth="1.5" />}
      {accessory === "cap" && <><path d="M35 42Q36 18 60 18T85 42Z" fill="#222831" /><path d="M60 40H98Q96 34 84 33Z" fill="#222831" /></>}
      <circle cx="51" cy="49" r="2.5" fill="#fff" />
      <circle cx="69" cy="49" r="2.5" fill="#fff" />
      {accessory === "glasses" && <g fill="none" stroke="#222831" strokeWidth="2"><circle cx="51" cy="49" r="7" /><circle cx="69" cy="49" r="7" /><path d="M58 49H62" /></g>}
      <path d="M52 60Q60 66 68 60" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const legends: Record<keyof Avatar, string> = {
  skin: "Skin tone", hair: "Hair style", hairColor: "Hair colour", outfit: "Outfit colour", outfitStyle: "Outfit style", accessory: "Accessory",
};

export function AvatarPicker({ value, onChange }: { value: Avatar; onChange: (a: Avatar) => void }) {
  return (
    <div className="space-y-4">
      {(Object.keys(legends) as (keyof Avatar)[]).map((key) => (
        <fieldset key={key}>
          <legend className="mb-1 font-semibold">{legends[key]}</legend>
          <div className="flex flex-wrap gap-2">
            {AVATAR_OPTIONS[key].map((option) => (
              <label key={option} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line bg-surface px-3 has-checked:border-indigo has-checked:bg-indigo-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
                <input type="radio" name={key} checked={value[key] === option} onChange={() => onChange({ ...value, [key]: option })} className="accent-indigo" />
                {option.startsWith("#") && <span aria-hidden className="size-4 rounded-full border border-black/20" style={{ background: option }} />}
                {AVATAR_LABELS[option]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Button type="button" variant="secondary" onClick={() => onChange(DEFAULT_AVATAR)}>Reset to the default character</Button>
    </div>
  );
}
