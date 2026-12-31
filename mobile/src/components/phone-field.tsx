import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { useState } from 'react';
import { View } from 'react-native';
import names from 'react-phone-number-input/locale/en.json';
import { SelectField } from './select-field';
import { Field } from './ui';

const flag = (code: string) => String.fromCodePoint(...[...code].map((l) => 127397 + l.charCodeAt(0)));
const COUNTRIES = getCountries()
  .map((code) => ({ value: code as string, label: `${flag(code)} ${(names as Record<string, string>)[code] ?? code} (+${getCountryCallingCode(code)})` }))
  .sort((a, b) => a.label.slice(5).localeCompare(b.label.slice(5)));

/** Phone version, built on libphonenumber-js: the library inside react-phone-number-input. */
export function PhoneField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const parsed = parsePhoneNumberFromString(value);
  const [country, setCountry] = useState<CountryCode>(parsed?.country ?? 'PK');
  const [text, setText] = useState(parsed?.formatNational() ?? '');
  const update = (nextText: string, nextCountry: CountryCode) => {
    const typer = new AsYouType(nextCountry);
    setText(typer.input(nextText));
    setCountry(nextCountry);
    onChange(typer.getNumberValue() ?? '');
  };
  return (
    <View>
      <SelectField label="Country code" options={COUNTRIES} value={[country]} onChange={([next]) => next && update(text, next as CountryCode)} />
      <Field label="Phone number" value={text} onChangeText={(v) => update(v, country)} keyboardType="phone-pad" autoComplete="tel" error={error} />
    </View>
  );
}
