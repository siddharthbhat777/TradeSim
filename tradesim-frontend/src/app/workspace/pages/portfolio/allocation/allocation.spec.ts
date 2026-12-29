import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Allocation } from './allocation';
import { describe, it, expect, beforeEach, vi } from 'vitest';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('Allocation', () => {
  let component: Allocation;
  let fixture: ComponentFixture<Allocation>;

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    await TestBed.configureTestingModule({
      imports: [Allocation]
    }).compileComponents();

    fixture = TestBed.createComponent(Allocation);
    fixture.componentRef.setInput('baseCurrency', 'INR');
    fixture.componentRef.setInput('data', []);

    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render empty state when allocation data is empty', () => {
    expect(fixture.debugElement.query(By.css('app-pie-chart'))).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No asset allocation data available yet.');
  });

  it('should render pie chart directly when 6 or fewer assets exist', () => {
    fixture.componentRef.setInput('data', [
      { id: 'cash', label: 'Cash Balance', value: 50000, color: 'var(--success)' },
      { id: '1', label: 'HDFCBANK', value: 120000, color: 'var(--chart-1)' }
    ]);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.css('app-pie-chart'))).toBeTruthy();
    expect(component.hasOverflow()).toBe(false);
    expect(component.chartEntries().length).toBe(2);
    expect(component.chartEntries()[0].label).toBe('HDFCBANK');
  });

  it('should group assets beyond top 5 into Others and open full allocation modal', () => {
    fixture.componentRef.setInput('data', [
      { id: 'cash', label: 'Cash Balance', value: 245000, color: 'var(--success)' },
      { id: '1', label: 'RELIANCE', value: 201000, color: 'var(--chart-1)' },
      { id: '2', label: 'HDFCBANK', value: 200000, color: 'var(--chart-2)' },
      { id: '3', label: 'TCS', value: 196000, color: 'var(--chart-3)' },
      { id: '4', label: 'AAPL', value: 195000, color: 'var(--chart-4)' },
      { id: '5', label: 'INFY', value: 160000, color: 'var(--chart-5)' },
      { id: '6', label: 'TMPV', value: 159000, color: 'var(--chart-1)' },
      { id: '7', label: 'AMZN', value: 144000, color: 'var(--chart-2)' }
    ]);
    fixture.detectChanges();

    expect(component.hasOverflow()).toBe(true);
    expect(component.chartEntries().length).toBe(6);
    expect(component.chartEntries()[5].label).toBe('Others (3)');
    expect(component.chartEntries()[5].value).toBe(463000);

    component.openFullAllocationModal();
    fixture.detectChanges();

    expect(component.showFullAllocationModal()).toBe(true);
    expect(component.filteredModalEntries().length).toBe(8);

    component.searchQuery.set('amzn');
    expect(component.filteredModalEntries().length).toBe(1);
    expect(component.filteredModalEntries()[0].label).toBe('AMZN');
  });
});