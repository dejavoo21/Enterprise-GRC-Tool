type MutableRef<T> = { current: T };

export function invalidateGovernanceRouteSelection(
  selectionSequence: MutableRef<number>,
  openedDeepLink: MutableRef<string>,
) {
  selectionSequence.current += 1;
  openedDeepLink.current = '';
}

export function claimGovernanceDeepLink(openedDeepLink: MutableRef<string>, key: string) {
  if (openedDeepLink.current === key) return false;
  openedDeepLink.current = key;
  return true;
}

export function clearGovernanceDeepLinkWhenAbsent(openedDeepLink: MutableRef<string>, requestedRecordId: string) {
  if (!requestedRecordId) openedDeepLink.current = '';
}

export function isCurrentGovernanceSelection(
  request: number,
  selectionSequence: MutableRef<number>,
  workspaceId: string,
  currentWorkspaceId: MutableRef<string>,
) {
  return request === selectionSequence.current && workspaceId === currentWorkspaceId.current;
}
