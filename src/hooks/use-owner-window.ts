/** Resolve the window that owns a DOM node (portal / iframe safe). */
export function getOwnerWindow(
	node: Node | null | undefined,
): Window | undefined {
	if (!node) return undefined;
	return node.ownerDocument?.defaultView ?? undefined;
}
