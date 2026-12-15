/** Match the stable CSS viewport for mobile scroll effects. */
export function viewportHeight(mobile = window.matchMedia('(max-width: 60em)').matches): number {
  return (mobile && document.getElementById('mobile-viewport')?.offsetHeight) || window.innerHeight;
}
