export function getShellDrawerState(open: boolean) {
  return {
    ariaHidden: !open,
    hidden: !open,
  } as const;
}
