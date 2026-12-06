"use client";

import { useEffect, useMemo, useState } from "react";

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
  }

  return <div className="grid gap-1.5">
    <label htmlFor={id} className="text-sm font-medium text-text-primary">{label}</label>
    <div className="flex min-w-0 overflow-hidden rounded-[8px] border border-border-default bg-white focus-within:border-fb-pink focus-within:ring-2 focus-within:ring-fb-pink/15">
      <select aria-label="Country calling code" value={countryCode} onChange={(event) => chooseCountry(event.target.value)} className="w-[118px] shrink-0 border-0 border-r border-border-light bg-[var(--bg-surface)] px-2 text-sm outline-none focus:ring-0">
        {countries.map((item, index) => <option key={`${item.code}-${index}`} value={item.code}>{item.flag} +{item.code} · {item.name}</option>)}
      </select>
      <input id={id} type="tel" inputMode="tel" autoComplete="tel-national" value={localDigits} required={required} maxLength={15} placeholder={placeholder} onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, 15);
        onChange(digits ? `+${country.code}${digits}` : "");
      }} className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 outline-none focus:ring-0" />
    </div>
    <span className="text-[11px] text-text-muted">Saved with country code {country.flag} +{country.code}</span>
  </div>;
}
