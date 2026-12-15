export const mobilePage = window.matchMedia('(max-width: 60em)');

export function pageScrollPosition(): number {
  const scroller = mobilePage.matches ? document.getElementById('page-scroll') : null;
  return scroller?.scrollTop ?? window.scrollY;
}

export function isPageScroll(event: Event): boolean {
  const target = event.target;
  return target === window || target === document ||
    (target instanceof HTMLElement && target.id === 'page-scroll');
}
