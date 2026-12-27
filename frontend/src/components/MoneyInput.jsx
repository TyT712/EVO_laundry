import { useState } from 'react';

const VI_FORMAT = new Intl.NumberFormat('vi-VN');

export default function MoneyInput({
  id,
  name,
  value,
  onChange,
  placeholder = '0',
  className = 'evo-input font-bold font-data',
  required = false,
  disabled = false,
  title,
  inputRef,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  'aria-required': ariaRequired,
}) {
  const [focused, setFocused] = useState(false);

  const rawString =
    value === null || value === undefined ? '' : String(value).replace(/\D/g, '');
  const numericVal = rawString === '' ? null : Number(rawString);
  const displayValue = focused
    ? rawString
    : numericVal !== null && !Number.isNaN(numericVal)
    ? VI_FORMAT.format(numericVal)
    : '';

  return (
    <input
      ref={inputRef}
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required={required}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-required={ariaRequired ?? (required ? 'true' : undefined)}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      placeholder={placeholder}
      value={displayValue}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const digitsOnly = e.target.value.replace(/\D/g, '');
        onChange?.(digitsOnly);
      }}
      className={className}
    />
  );
}
