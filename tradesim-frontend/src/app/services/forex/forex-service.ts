import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { finalize, Observable, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environment/environment';
import { skipInterceptors } from '../../shared/utils/http-context';
import { Country, CountryDefaultsResponse } from '../../models/forex';

@Injectable({
  providedIn: 'root'
})
export class ForexService {
  private readonly http = inject(HttpClient);
  private readonly forexURL = `${environment.apiBaseURL}/forex`;
  private inFlightCountries$: Observable<Country[]> | null = null;

  readonly countries = signal<Country[]>([]);
  readonly isCountriesLoaded = signal<boolean>(false);

  constructor() {
    this.loadCountries();
  }

  loadCountries(): void {
    if (this.isCountriesLoaded() || this.inFlightCountries$) {
      return;
    }
    this.fetchCountries().subscribe();
  }

  fetchCountries(): Observable<Country[]> {
    if (!this.inFlightCountries$) {
      this.inFlightCountries$ = this.http.get<Country[]>(`${this.forexURL}/countries`, {
        context: skipInterceptors({ loader: true })
      }).pipe(
        tap((countries) => {
          this.countries.set(countries);
          this.isCountriesLoaded.set(true);
        }),
        finalize(() => {
          this.inFlightCountries$ = null;
        }),
        shareReplay(1)
      );
    }

    return this.inFlightCountries$;
  }

  getCountryName(code: string): string {
    if (!code) {
      return '';
    }
    const found = this.countries().find(c => c.code.toUpperCase() === code.toUpperCase());
    return found ? found.name : code;
  }

  getSupportedCurrencies(): Observable<string[]> {
    return this.http.get<string[]>(`${this.forexURL}/currencies`, {
      context: skipInterceptors({ loader: true })
    });
  }

  getCurrencyForCountry(countryCode: string): Observable<CountryDefaultsResponse> {
    return this.http.get<CountryDefaultsResponse>(`${this.forexURL}/country-currency/${countryCode}`, {
      context: skipInterceptors({ loader: true })
    });
  }

  getExchangeRate(source: string, target: string): Observable<number> {
    const params = new HttpParams()
      .set('source', source)
      .set('target', target);

    return this.http.get<number>(`${this.forexURL}/rate`, {
      params,
      context: skipInterceptors({ loader: true })
    });
  }
}