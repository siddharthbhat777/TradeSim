import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environment/environment';
import { skipInterceptors } from '../../shared/utils/http-context';
import { PositionResponse } from '../../models/position';

@Injectable({
  providedIn: 'root'
})
export class PositionService {
  private readonly http = inject(HttpClient);
  private readonly positionsURL = `${environment.apiBaseURL}/positions`;

  private readonly positionsState = signal<PositionResponse[]>([]);
  public readonly positions = this.positionsState.asReadonly();

  loadPositions(): void {
    this.getPositions().subscribe({
      next: (data) => this.positionsState.set(data),
      error: () => this.positionsState.set([])
    });
  }

  getPositions(): Observable<PositionResponse[]> {
    return this.http.get<PositionResponse[]>(this.positionsURL, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }
}