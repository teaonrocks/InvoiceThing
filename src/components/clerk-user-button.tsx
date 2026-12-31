import { UserButton } from "@clerk/clerk-react";

const userButtonAppearance = {
	elements: {
		// Enlarges the 28px photo to a 40px target.
		userButtonTrigger: {
			padding: "0.375rem",
		},
		userButtonPopoverRootBox: {
			pointerEvents: "auto" as const,
		},
		userButtonPopoverCard: {
			pointerEvents: "auto" as const,
		},
		organizationSwitcherPopoverRootBox: {
			pointerEvents: "auto" as const,
		},
	},
};

export function ClerkUserButton() {
	return (
		<UserButton
			afterSignOutUrl="/"
			appearance={userButtonAppearance}
		/>
	);
}
