import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export const authAppearance = {
	variables: {
		colorPrimary: "#0a0a0a",
		borderRadius: "0.875rem",
		fontFamily: "inherit",
	},
};

export function PublicHeader() {
	return (
		<header className="flex items-center justify-between px-5 py-4 sm:px-8">
			<Link to="/" className="rounded-full">
				<Logo />
			</Link>
			<Button variant="outline" size="sm" asChild>
				<Link to="/">
					<ArrowLeft />
					Home
				</Link>
			</Button>
		</header>
	);
}

export function AuthPage({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-screen flex-col">
			<PublicHeader />
			<main className="flex flex-1 items-center justify-center px-5 py-10">
				{children}
			</main>
			<footer className="px-5 py-6 text-center text-sm text-muted-foreground">
				<Link to="/privacy" className="underline underline-offset-4">
					Privacy policy
				</Link>
			</footer>
		</div>
	);
}
