import { formatDate } from '@angular/common';
import { FormBuilder, Validators } from '@angular/forms';
import { Currency } from '../../core/model/currency.model';
import { Rate } from '../../core/model/rate.model';
import {
  calculateAmount,
  calculateEffectiveRate,
  combineDateAndTime,
  roundToDecimals,
} from '../../core/utils';

export type RateOption = { label: string } & Rate;

export const CUSTOM_RATE: RateOption = {
  date: '',
  label: 'Custom (received/base amount)',
  rate: -1,
  base: 'custom',
  quote: 'custom',
};

export interface TransactionFormInitOptions {
  isBaseDisabled: boolean;
  userBaseCurrency: Currency | null;
  defaultDescription: string;
}

export interface TransactionFormPayload {
  description: string;
  date: string;
  baseCurrency: string;
  currency: string;
  amount: number;
  exchangeRate: number;
  baseAmount: number;
}

/**
 * Formats historical exchange rates into dropdown options with a prepended custom rate entry.
 */
export function formatRateOptions(
  rates: Rate[],
  currencies: Currency[],
  locale: string,
): RateOption[] {
  return [
    CUSTOM_RATE,
    ...rates.map((rate) => {
      const baseCurrency = currencies.find((c) => c.isoCode === rate.base);
      const quoteCurrency = currencies.find((c) => c.isoCode === rate.quote);
      const formattedDate = formatDate(rate.date, 'shortDate', locale);
      return {
        ...rate,
        label: `${formattedDate}: 1${baseCurrency?.symbol ?? rate.base} = ${rate.rate}${quoteCurrency?.symbol ?? rate.quote}`,
      };
    }),
  ];
}

/**
 * Encapsulates the reactive FormGroup definition, validation rules, rate recalculations,
 * reset behavior, and payload serialization for transaction entry (sales and adjustments).
 */
export class TransactionForm {
  readonly group;

  constructor(fb: FormBuilder, defaultDescription = '') {
    this.group = fb.group({
      description: [defaultDescription, [Validators.maxLength(100)]],
      date: [new Date(), [Validators.required]],
      time: [new Date(), [Validators.required]],
      baseCurrency: [{ value: null as Currency | null, disabled: true }, [Validators.required]],
      currency: [null as Currency | null, [Validators.required]],
      baseAmount: [null as number | null, [Validators.required, Validators.min(0.01)]],
      amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
      exchangeRate: [CUSTOM_RATE as RateOption | null, [Validators.required]],
    });
  }

  initialize({ isBaseDisabled, userBaseCurrency, defaultDescription }: TransactionFormInitOptions): void {
    if (isBaseDisabled) {
      this.group.controls.baseCurrency.disable();
      this.group.patchValue({
        description: defaultDescription,
        baseCurrency: userBaseCurrency,
      });
    } else {
      this.group.controls.baseCurrency.enable();
      this.group.patchValue({
        description: defaultDescription,
        currency: userBaseCurrency,
      });
    }
  }

  reset({ isBaseDisabled, userBaseCurrency, defaultDescription }: TransactionFormInitOptions): void {
    this.group.reset({
      description: defaultDescription,
      date: new Date(),
      time: new Date(),
      baseCurrency: isBaseDisabled ? userBaseCurrency : null,
      currency: !isBaseDisabled ? userBaseCurrency : null,
      baseAmount: null,
      amount: null,
      exchangeRate: CUSTOM_RATE,
    });
    this.group.controls.amount.enable();

    if (isBaseDisabled) {
      this.group.controls.baseCurrency.disable();
    } else {
      this.group.controls.baseCurrency.enable();
    }
  }

  getSelectedCurrencyPair(): { baseCurrencyCode: string; targetCurrencyCode: string } | null {
    const base = this.group.getRawValue().baseCurrency?.isoCode;
    const target = this.group.getRawValue().currency?.isoCode;
    if (!base || !target || base === target) {
      return null;
    }
    return { baseCurrencyCode: base, targetCurrencyCode: target };
  }

  recalculateAmount(baseAmount: number | null): void {
    const { exchangeRate } = this.group.getRawValue();
    if (exchangeRate?.quote !== 'custom' && exchangeRate?.rate && baseAmount) {
      this.group.patchValue({
        amount: calculateAmount(baseAmount, exchangeRate.rate),
      });
    }
  }

  onExchangeRateSelected(rate: Rate | null): void {
    if (rate && rate.quote !== 'custom') {
      this.group.controls.amount.disable();
    } else {
      this.group.controls.amount.enable();
      return;
    }
    const { baseAmount, amount } = this.group.getRawValue();
    const calculatedAmount =
      rate?.rate && baseAmount ? calculateAmount(baseAmount, rate.rate) : amount;
    this.group.patchValue({
      amount: calculatedAmount,
    });
  }

  formatDecimals(controlName: 'baseAmount' | 'amount', decimals: number): void {
    const control = this.group.controls[controlName];
    if (!control.value) {
      return;
    }
    control.setValue(roundToDecimals(control.value, decimals));
  }

  toPayload(): TransactionFormPayload | null {
    if (this.group.invalid) {
      this.group.markAllAsTouched();
      return null;
    }

    const { description, date, time, currency, amount, baseAmount, exchangeRate, baseCurrency } =
      this.group.getRawValue();

    if (!date || !time || !currency || !amount || !exchangeRate || !baseCurrency || !baseAmount) {
      return null;
    }

    const rate =
      exchangeRate.quote === CUSTOM_RATE.quote && baseAmount
        ? calculateEffectiveRate(amount, baseAmount)
        : exchangeRate.rate;

    return {
      description: description ?? '',
      date: combineDateAndTime(date, time),
      baseCurrency: baseCurrency.isoCode,
      currency: currency.isoCode,
      amount,
      exchangeRate: rate,
      baseAmount,
    };
  }

  get baseCurrencySymbol(): string {
    return this.group.getRawValue().baseCurrency?.symbol ?? '';
  }

  get currencySymbol(): string {
    return this.group.getRawValue().currency?.symbol ?? '';
  }
}
