import { SignUp } from "@clerk/clerk-react";
import { createFileRoute } from "@tanstack/react-router";
import { AuthPage, authAppearance } from "@/components/auth-page";

export const Route = createFileRoute("/sign-up/$")({
	component: SignUpPage,
});

function SignUpPage() {
	return (
		<AuthPage>
			<SignUp
				routing="path"
				path="/sign-up"
				signInUrl="/sign-in"
				appearance={authAppearance}
			/>
		</AuthPage>
	);
}
