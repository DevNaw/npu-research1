import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResearcherStatisticsComponent } from './researcher-statistics.component';

describe('ResearcherStatisticsComponent', () => {
  let component: ResearcherStatisticsComponent;
  let fixture: ComponentFixture<ResearcherStatisticsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ResearcherStatisticsComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ResearcherStatisticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
