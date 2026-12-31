import type { ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PublicHeader } from "@/components/auth-page";

export const Route = createFileRoute("/privacy")({
	head: () => ({ meta: [{ title: "Privacy policy | Pare Invoice" }] }),
	component: PrivacyPage,
});

const CONTACT_EMAIL = "arxherchua@gmail.com";

function PrivacyPage() {
	return (
		<div className="min-h-screen">
			<PublicHeader />
			<main className="mx-auto max-w-2xl px-5 pb-20 pt-6 leading-relaxed sm:px-8 sm:pt-10">
				<h1 className="text-4xl font-bold tracking-tight">Privacy policy</h1>
				<p className="mt-3 text-muted-foreground">
					Last updated 29 December 2026
				</p>
				<p className="mt-6">
					Pare Invoice is run by Archer Chua. It keeps only what it needs to make
					your invoices. Your data is never sold, used for advertising or used to
					train AI.
				</p>

				<PolicySection title="What's kept">
					<p>
						Your clients, invoices, receipts, logo and settings are kept until
						you delete them. Your name, email address and picture come from
						Google when you sign in, and are held by the sign-in service.
					</p>
				</PolicySection>

				<PolicySection title="Google Calendar">
					<p>
						This is optional and read-only. The app reads the title, time and
						attendees of events in the week you're viewing, to list them, fill in
						an invoice and suggest the client. Events aren't saved, except for
						the details you put on an invoice. Nobody reads them, unless you ask
						for help or it's needed for security or by law.
					</p>
					<p>
						You can disconnect it in your{" "}
						<PolicyLink href="https://myaccount.google.com/connections">
							Google Account
						</PolicyLink>
						. Pare Invoice's use and transfer of information received from Google
						APIs follows the{" "}
						<PolicyLink href="https://developers.google.com/terms/api-services-user-data-policy">
							Google API Services User Data Policy
						</PolicyLink>
						, including the Limited Use requirements.
					</p>
				</PolicySection>

				<PolicySection title="Who handles it">
					<p>
						Clerk (sign-in and Google access), Convex (storage), Vercel
						(hosting) and PostHog (usage and errors, linked to an account ID).
						Fonts load from Google and jsDelivr. These services see your IP
						address, may work outside your country, and use cookies to keep you
						signed in and count visits.
					</p>
				</PolicySection>

				<PolicySection title="Deleting your data">
					<p>
						Deleting an invoice also deletes its receipts. To delete everything,
						get a copy or ask a question, email{" "}
						<PolicyLink href={`mailto:${CONTACT_EMAIL}`}>
							{CONTACT_EMAIL}
						</PolicyLink>
						. If this policy changes, the date above will too. You'll be asked
						before Google data is used in a new way.
					</p>
				</PolicySection>
			</main>
		</div>
	);
}

function PolicySection({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="mt-8 space-y-3">
			<h2 className="text-xl font-bold tracking-tight">{title}</h2>
			{children}
		</section>
	);
}

function PolicyLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a href={href} className="font-medium underline underline-offset-4">
			{children}
		</a>
	);
}
