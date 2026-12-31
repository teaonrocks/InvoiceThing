import { SignIn } from "@clerk/clerk-react";
import { createFileRoute } from "@tanstack/react-router";
import { AuthPage, authAppearance } from "@/components/auth-page";

export const Route = createFileRoute("/sign-in/$")({
	component: SignInPage,
});

function SignInPage() {
	return (
		<AuthPage>
			<SignIn
				routing="path"
				path="/sign-in"
				signUpUrl="/sign-up"
				appearance={authAppearance}
			/>
		</AuthPage>
	);
}
