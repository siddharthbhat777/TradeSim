import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environment/environment';
import { skipInterceptors } from '../../shared/utils/http-context';
import { SimulationStatusResponse, UpdateSimulationConfigRequest } from '../../models/simulation';

@Injectable({
  providedIn: 'root'
})
export class SimulationService {
  private readonly http = inject(HttpClient);
  private readonly simulationUrl = `${environment.apiBaseURL}/admin/simulation`;

  getStatus(): Observable<SimulationStatusResponse> {
    return this.http.get<SimulationStatusResponse>(`${this.simulationUrl}/status`, {
      context: skipInterceptors({ loader: true })
    });
  }

  updateConfig(request: UpdateSimulationConfigRequest): Observable<SimulationStatusResponse> {
    return this.http.put<SimulationStatusResponse>(`${this.simulationUrl}/config`, request, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }

  triggerCorporateCycle(): Observable<SimulationStatusResponse> {
    return this.http.post<SimulationStatusResponse>(`${this.simulationUrl}/corporate-cycle/trigger`, {}, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }
}