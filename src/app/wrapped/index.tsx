import { useEffect, useMemo } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { usePostHog } from "@posthog/react";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { WrappedStory } from "@/components/wrapped/story";
import { useAppData } from "@/context/app-data-provider";
import { buildWrapped, getWrappedYear } from "@/lib/wrapped";

export const Route = createFileRoute("/wrapped/")({
	validateSearch: (search: Record<string, unknown>): { year?: number } => ({
		year: Number.isInteger(search.year) ? Number(search.year) : undefined,
	}),
	head: () => ({ meta: [{ title: "Wrapped | Pare Invoice" }] }),
	component: WrappedPage,
});

function WrappedPage() {
	const { invoices } = useAppData();
	const { year = getWrappedYear() } = Route.useSearch();
	const posthog = usePostHog();
	const wrapped = useMemo(
		() => invoices && buildWrapped(invoices, year),
		[invoices, year],
	);
	const isFull = wrapped?.isFull;

	useEffect(() => {
		if (isFull !== undefined) {
			posthog.capture("wrapped_opened", { year, is_full: isFull });
		}
	}, [posthog, year, isFull]);

	if (wrapped) return <WrappedStory key={year} wrapped={wrapped} />;

	return (
		<main className="flex min-h-svh flex-col items-center justify-center px-6 text-center">
			<LogoMark className="size-14" />
			{invoices ? (
				<>
					<h1 className="mt-8 text-3xl font-bold tracking-tight">
						Nothing to wrap for {year}
					</h1>
					<p className="mt-3 max-w-sm text-muted-foreground">
						Wrapped covers the invoices you've sent. Drafts don't count.
					</p>
					<Button className="mt-8" asChild>
						<Link to="/dashboard">Back to dashboard</Link>
					</Button>
				</>
			) : (
				<div role="status" className="mt-6">
					<Spinner className="size-5 text-muted-foreground" />
					<span className="sr-only">Loading your Wrapped</span>
				</div>
			)}
		</main>
	);
}
