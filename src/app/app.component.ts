import {Component, ElementRef, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {LenisService} from "./services/lenis.service";
import {mobilePage} from './shared/page-scroll';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit, OnDestroy {

    @ViewChild('pageScroll', {static: true}) private pageScroll!: ElementRef<HTMLElement>;

    title = 'Valentin Koparov';
    introFinished = false;

    constructor(private lenisService: LenisService) {
    }

    ngOnInit(): void {
        this.setScrollContainer();
        mobilePage.addEventListener('change', this.setScrollContainer);
    }

    ngOnDestroy(): void {
        mobilePage.removeEventListener('change', this.setScrollContainer);
    }

    private readonly setScrollContainer = (): void => {
        this.lenisService.setPageWrapper(mobilePage.matches ? this.pageScroll.nativeElement : undefined);
    };
}
