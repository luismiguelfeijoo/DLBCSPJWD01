import { Component, computed, inject, LOCALE_ID } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTimepickerModule } from '@angular/material/timepicker';
import { merge } from 'rxjs';
import { Rate } from '../../core/model/rate.model';
import { TransactionFormStore } from '../../core/store/transaction-form.store';
import { formatRateOptions, TransactionForm } from './transaction.form';

@Component({
  selector: 'app-transaction-form',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatDatepickerModule,
    MatTimepickerModule,
    MatIconModule,
  ],
  templateUrl: './transaction-form.component.html',
})
export class TransactionFormComponent {
  // Dependencies / Injected Services
  private readonly formStore = inject(TransactionFormStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly transactionForm = new TransactionForm(
    inject(FormBuilder),
    this.formStore.defaultDescription(),
  );

  // Template-bound Form & Signals (derived from store)
  readonly form = this.transactionForm.group;
  readonly title = computed(() => this.formStore.config().title);
  readonly baseCurrencyLabel = computed(() => this.formStore.config().baseCurrencyLabel);
  readonly currencyLabel = computed(() => this.formStore.config().currencyLabel);
  readonly placeholder = computed(() => this.formStore.config().placeholder);
  readonly baseCurrencies = this.formStore.baseCurrencies;
  readonly currencies = this.formStore.currencies;
  readonly isSaving = this.formStore.isSaving;

  // Computed list of exchange rates (custom rate + loaded historical rates)
  readonly rates = computed(() =>
    formatRateOptions(this.formStore.rates(), this.formStore.currencies(), this.locale),
  );

  constructor() {
    this.transactionForm.initialize(this.getInitOptions());
    this.setupListeners();
  }

  private getInitOptions() {
    return {
      isBaseDisabled: this.formStore.config().isBaseCurrencyDisabled,
      userBaseCurrency: this.formStore.userBaseCurrency(),
      defaultDescription: this.formStore.defaultDescription(),
    };
  }

  private setupListeners(): void {
    merge(
      this.form.controls.baseCurrency.valueChanges,
      this.form.controls.currency.valueChanges,
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        const pair = this.transactionForm.getSelectedCurrencyPair();
        if (pair) {
          this.formStore.loadRates(pair);
        }
      });

    this.form.controls.baseAmount.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((baseAmount) => {
        this.transactionForm.recalculateAmount(baseAmount);
      });
  }

  resetForm(): void {
    this.transactionForm.reset(this.getInitOptions());
  }

  onSave(): void {
    const payload = this.transactionForm.toPayload();
    if (payload) {
      this.formStore.saveTransaction(payload);
    }
  }

  onExchangeRateSelected(rate: Rate | null): void {
    this.transactionForm.onExchangeRateSelected(rate);
  }

  formatDecimals(controlName: 'baseAmount' | 'amount', decimals: number): void {
    this.transactionForm.formatDecimals(controlName, decimals);
  }

  get baseCurrencySymbol(): string {
    return this.transactionForm.baseCurrencySymbol;
  }

  get currencySymbol(): string {
    return this.transactionForm.currencySymbol;
  }
}
