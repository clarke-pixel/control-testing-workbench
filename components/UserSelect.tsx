"use client";

export function UserSelect(props: { defaultValue?: string; options: { value: string; label: string }[] }) {
  return (
    <select
      id="userId"
      name="userId"
      defaultValue={props.defaultValue}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="rounded border border-slate-500 bg-slate-800 px-2 py-1 text-white"
    >
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
