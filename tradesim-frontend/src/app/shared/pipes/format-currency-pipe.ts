import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
    name: 'formatCurrency'
})
export class FormatCurrencyPipe implements PipeTransform {
    transform(
        value: number | string | null | undefined,
        currencyCode?: string | null,
        style: 'currency' | 'decimal' = 'currency',
        maxFraction = 2,
        compact = false
    ): string {
        if (value === null || value === undefined || value === '') return '0.00';

        const numValue = typeof value === 'string' ? parseFloat(value) : value;
        if (Number.isNaN(numValue)) return '0.00';

        const code = currencyCode || 'INR';
        const locale = code === 'INR' ? 'en-IN' : 'en-US';

        if (compact) {
            return this.formatCompact(numValue, code, locale, style, maxFraction);
        }

        const minFrac = maxFraction === 0 ? 0 : 2;
        const maxFrac = Math.max(minFrac, maxFraction);

        return new Intl.NumberFormat(locale, {
            style,
            currency: style === 'currency' ? code : undefined,
            minimumFractionDigits: minFrac,
            maximumFractionDigits: maxFrac
        }).format(numValue);
    }

    private formatCompact(
        numValue: number,
        code: string,
        locale: string,
        style: 'currency' | 'decimal',
        maxFraction: number
    ): string {
        const absValue = Math.abs(numValue);

        if (absValue < 1_000) {
            const minFrac = maxFraction === 0 ? 0 : 2;
            const maxFrac = Math.max(minFrac, maxFraction);
            return new Intl.NumberFormat(locale, {
                style,
                currency: style === 'currency' ? code : undefined,
                minimumFractionDigits: minFrac,
                maximumFractionDigits: maxFrac
            }).format(numValue);
        }

        let scaled = absValue;
        let suffix = '';

        if (code === 'INR') {
            if (absValue >= 1e12) {
                scaled = absValue / 1e12;
                suffix = 'L Cr';
            } else if (absValue >= 1e7) {
                scaled = absValue / 1e7;
                suffix = ' Cr';
            } else if (absValue >= 1e5) {
                scaled = absValue / 1e5;
                suffix = ' L';
            } else {
                scaled = absValue / 1e3;
                suffix = 'K';
            }
        } else if (absValue >= 1e12) {
            scaled = absValue / 1e12;
            suffix = 'T';
        } else if (absValue >= 1e9) {
            scaled = absValue / 1e9;
            suffix = 'B';
        } else if (absValue >= 1e6) {
            scaled = absValue / 1e6;
            suffix = 'M';
        } else {
            scaled = absValue / 1e3;
            suffix = 'K';
        }

        const formattedNumber = new Intl.NumberFormat(locale, {
            style: 'decimal',
            minimumFractionDigits: 0,
            maximumFractionDigits: Math.max(0, maxFraction)
        }).format(scaled);

        const sign = numValue < 0 ? '-' : '';
        const prefix = style === 'currency' ? this.getCurrencySymbol(locale, code) : '';

        return `${sign}${prefix}${formattedNumber}${suffix}`;
    }

    private getCurrencySymbol(locale: string, code: string): string {
        const parts = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: code
        }).formatToParts(0);

        return parts.find(part => part.type === 'currency')?.value ?? code;
    }
}