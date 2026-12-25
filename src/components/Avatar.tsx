import { useRef } from 'react';
import { Camera, User } from 'lucide-react';

interface Props {
  url: string | null;
  name: string;
  size?: number;
  editable?: boolean;
  onChange?: (file: File) => void;
}

export default function Avatar({ url, name, size = 40, editable, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const initials = name.trim().split(' ').map((w) => w[0]).slice(0, 2).join('');

  return (
    <div
      className="relative rounded-full bg-slate-200 overflow-hidden flex-shrink-0"
      style={{ width: size, height: size }}
      onClick={() => editable && inputRef.current?.click()}
      role={editable ? 'button' : undefined}
    >
      {url ? (
        <img src={url} alt={name} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-slate-500" style={{ fontSize: size * 0.36 }}>
          <User size={size * 0.5} />
        </div>
      )}
      {editable && (
        <>
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white opacity-0 hover:opacity-100 active:opacity-100 transition-opacity">
            <Camera size={size * 0.4} />
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && onChange) onChange(f);
              e.target.value = '';
            }}
          />
        </>
      )}
      {initials && !url && (
        <span className="absolute bottom-0 right-0 text-[9px] text-slate-400">{initials}</span>
      )}
    </div>
  );
}
