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

export function clearGovernanceDeepLinkWhenAbsent(
  selectionSequence: MutableRef<number>,
  openedDeepLink: MutableRef<string>,
  requestedRecordId: string,
) {
  if (requestedRecordId) return false;
  selectionSequence.current += 1;
  openedDeepLink.current = '';
  return true;
}

export function isCurrentGovernanceSelection(
  request: number,
  selectionSequence: MutableRef<number>,
  workspaceId: string,
  currentWorkspaceId: MutableRef<string>,
) {
  return request === selectionSequence.current && workspaceId === currentWorkspaceId.current;
}
