"use client";
import React from 'react';
import { NumericFormat } from 'react-number-format';

export default function CurrencyInput({ id, value, onChange, placeholder, style, className, prefix = '$', max }) {
  return (
    <NumericFormat
      id={id}
      value={value}
      onValueChange={(values) => {
        if (onChange) {
          onChange(values.value); // passes back the unformatted string representation of the number
        }
      }}
      isAllowed={
        max !== undefined
          ? (values) => values.floatValue === undefined || values.floatValue <= max
          : undefined
      }
      thousandSeparator=","
      decimalScale={0}
      allowNegative={false}
      prefix={prefix}
      placeholder={placeholder}
      style={style}
      className={className}
    />
  );
}
