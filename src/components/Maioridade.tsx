"use client";

export function Maioridade({ ok, onChange }: { ok: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-borda bg-superficie-2 p-4">
      <input
        type="checkbox"
        checked={ok}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-6 w-6 shrink-0 accent-[#e8798f]"
      />
      <span>
        Tenho 18 anos ou mais e participo por vontade própria. Sei que posso mudar de ideia sobre qualquer coisa, a
        qualquer momento.
      </span>
    </label>
  );
}
