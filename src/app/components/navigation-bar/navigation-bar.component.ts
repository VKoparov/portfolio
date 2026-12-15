import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Observable, Subject} from "rxjs";
import {LenisService} from '../../services/lenis.service';

@Component({
    selector: 'app-navigation-bar',
    templateUrl: './navigation-bar.component.html',
    styleUrls: ['./navigation-bar.component.scss']
})
export class NavigationBarComponent implements OnInit {

    @Input() event!: Observable<string>;

    currentLocation!: string;

    menuItemClickEvent: Subject<void> = new Subject<void>();

    @Output() navigationOpenChange = new EventEmitter<boolean>();
    @Output() logoVisibilityChange = new EventEmitter<boolean>();
    private logoVisible = false;

    get isLogoVisible(): boolean { return this.logoVisible; }

    set isLogoVisible(visible: boolean) {
        if (visible === this.logoVisible) return;
        this.logoVisible = visible;
        this.logoVisibilityChange.emit(visible);
    }

    isNavigationOpen: boolean = false;

    isBackgroundReady = false;

    async handleBackgroundLoad(image: HTMLImageElement): Promise<void> {
        try {
            await image.decode();
            this.isBackgroundReady = true;
        } catch {
            // Keep the dark fallback if the image cannot be decoded.
        }
    }

    readonly siteNavigation: string[] = [
        'app-homepage',
        'app-what-i-do',
        'app-about-me',
        'app-reviews',
        'app-projects',
        'app-contacts'
    ];

    private readonly homepage: string = 'app-homepage';

    constructor(private readonly lenis: LenisService) {}

    ngOnInit(): void {
        this.event.subscribe(location => {
            this.currentLocation = location;
            this.isLogoVisible = location !== this.homepage;
        });
    }

    handleNavigationOpenEvent() {
        this.isNavigationOpen = !this.isNavigationOpen;
        this.isLogoVisible = this.currentLocation !== this.homepage || this.isNavigationOpen;
        this.handleMainScrollBehavior();
    }

    scrollIntoPage(elementId: string) {
        this.menuItemClickEvent.next();

        const element = `${elementId.toLowerCase()}`;

        this.isNavigationOpen = false;
        this.isLogoVisible = this.currentLocation !== this.homepage;
        this.handleMainScrollBehavior();

        (document.getElementsByTagName(element)[0] as HTMLElement)
            .scrollIntoView({behavior: 'smooth'});
    }

    formatNavigation(navigation: string): string {
        navigation = navigation
            .replace('app-', '')
            .replaceAll('-', ' ');
        return navigation[0].toUpperCase() + navigation.substring(1).toLowerCase();
    }

    private handleMainScrollBehavior() {
        this.navigationOpenChange.emit(this.isNavigationOpen);
        document.body.style.overflow = this.isNavigationOpen ? 'hidden' : '';
        if (this.isNavigationOpen) this.lenis.pause();
        else this.lenis.resume();
    }
}
