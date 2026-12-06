"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const countries = [
  { name: "Nepal", flag: "🇳🇵", code: "977" },
  { name: "India", flag: "🇮🇳", code: "91" },
  { name: "Bangladesh", flag: "🇧🇩", code: "880" },
  { name: "Bhutan", flag: "🇧🇹", code: "975" },
  { name: "Sri Lanka", flag: "🇱🇰", code: "94" },
  { name: "Pakistan", flag: "🇵🇰", code: "92" },
  { name: "China", flag: "🇨🇳", code: "86" },
  { name: "Japan", flag: "🇯🇵", code: "81" },
  { name: "South Korea", flag: "🇰🇷", code: "82" },
  { name: "Thailand", flag: "🇹🇭", code: "66" },
  { name: "Singapore", flag: "🇸🇬", code: "65" },
  { name: "Malaysia", flag: "🇲🇾", code: "60" },
  { name: "Indonesia", flag: "🇮🇩", code: "62" },
  { name: "Philippines", flag: "🇵🇭", code: "63" },
  { name: "Myanmar", flag: "🇲🇲", code: "95" },
  { name: "United Arab Emirates", flag: "🇦🇪", code: "971" },
  { name: "Qatar", flag: "🇶🇦", code: "974" },
  { name: "Saudi Arabia", flag: "🇸🇦", code: "966" },
  { name: "United Kingdom", flag: "🇬🇧", code: "44" },
  { name: "United States", flag: "🇺🇸", code: "1" },
  { name: "Canada", flag: "🇨🇦", code: "1" },
  { name: "Australia", flag: "🇦🇺", code: "61" },
  { name: "New Zealand", flag: "🇳🇿", code: "64" },
  { name: "Germany", flag: "🇩🇪", code: "49" },
  { name: "France", flag: "🇫🇷", code: "33" },
  { name: "Hong Kong", flag: "🇭🇰", code: "852" },
];

function countryForValue(value: string) {
  if (!value.startsWith("+")) return countries[0];
  const digits = value.slice(1).replace(/\D/g, "");
  return [...countries].sort((a, b) => b.code.length - a.code.length).find((country) => digits.startsWith(country.code)) || countries[0];
}

export function PhoneNumberInput({
  id,
  label,
  value,
  onChange,
  required,
  placeholder = "98XXXXXXXX",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const [countryCode, setCountryCode] = useState(countryForValue(value).code);
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLDetailsElement>(null);
  const pickerButton = useRef<HTMLElement>(null);
  const matches = countries.filter((item) => `${item.name} +${item.code}`.toLowerCase().includes(query.trim().toLowerCase()));
  const country = useMemo(() => countries.find((item) => item.code === countryCode) || countries[0], [countryCode]);
  const allDigits = value.replace(/\D/g, "");
  const localDigits = value.startsWith("+") && allDigits.startsWith(country.code)
    ? allDigits.slice(country.code.length)
    : allDigits;

  useEffect(() => {
    if (value.startsWith("+")) setCountryCode(countryForValue(value).code);
  }, [value]);

  function chooseCountry(code: string) {
    const next = countries.find((item) => item.code === code) || countries[0];
    const local = localDigits;
    setCountryCode(code);
    onChange(local ? `+${next.code}${local}` : "");
    if (picker.current) picker.current.open = false;
    pickerButton.current?.focus();
    setQuery("");
  }

  return <div className="grid gap-1.5">
    <label htmlFor={id} className="text-sm font-medium text-text-primary">{label}</label>
    <div className="flex min-w-0 rounded-[8px] border border-border-default bg-white focus-within:border-fb-pink focus-within:ring-2 focus-within:ring-fb-pink/15">
      <details ref={picker} className="relative shrink-0 border-r border-border-light" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }} onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.currentTarget.open = false;
        pickerButton.current?.focus();
      }}>
        <summary ref={pickerButton} aria-label={`Country calling code: ${country.name} +${country.code}`} className="cursor-pointer px-2 py-2.5 text-sm">{country.flag} +{country.code}</summary>
        <div className="absolute left-0 z-20 mt-1 w-56 rounded-lg border border-border-light bg-white p-2 shadow-md">
          <input aria-label="Search countries or calling codes" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Country or code" />
          <ul className="mt-1 max-h-52 overflow-y-auto">
            {matches.map((item) => <li key={item.name}><button type="button" onClick={() => chooseCountry(item.code)} className="min-h-10 w-full px-2 text-left text-sm hover:bg-gray-100">{item.flag} {item.name} +{item.code}</button></li>)}
            {!matches.length && <li className="px-2 py-2 text-sm">No matching countries</li>}
          </ul>
        </div>
      </details>
      <input id={id} type="tel" inputMode="tel" autoComplete="tel-national" value={localDigits} required={required} maxLength={15 - country.code.length} placeholder={placeholder} onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, 15 - country.code.length);
        onChange(digits ? `+${country.code}${digits}` : "");
      }} className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 outline-none focus:ring-0" />
    </div>
    <span className="text-[11px] text-text-muted">Saved with country code {country.flag} +{country.code}</span>
  </div>;
}
