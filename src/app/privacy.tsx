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
			<main className="mx-auto max-w-2xl px-5 pb-20 pt-6 sm:px-8 sm:pt-10">
				<h1 className="text-4xl font-bold tracking-tight">Privacy policy</h1>
				<p className="mt-3 text-muted-foreground">
					Last updated 29 December 2026
				</p>
				<p className="mt-6 leading-relaxed">
					Pare Invoice is an invoicing app run by Archer Chua. This page explains
					what the app collects, why, and who else handles it. If anything is
					unclear, email <ContactLink />.
				</p>

				<PolicySection title="What the app stores">
					<ul className="list-disc space-y-2 pl-5">
						<li>
							<strong>Your account:</strong> your name, email address and profile
							picture, which come from Google when you sign in.
						</li>
						<li>
							<strong>Your work:</strong> clients and their contact details,
							invoices, line items, expenses, receipt images, your logo, payment
							instructions and settings.
						</li>
					</ul>
					<p>
						This is used to run the app: to sign you in, show your records and
						create your invoices. If you add someone else's details, such as a
						client's, make sure you're allowed to.
					</p>
				</PolicySection>

				<PolicySection title="Google Calendar">
					<p>
						Connecting Google Calendar is optional. If you do, the app gets
						read-only access to your calendar events, so you can turn one into an
						invoice. It can't add, change or delete events.
					</p>
					<ul className="list-disc space-y-2 pl-5">
						<li>
							<strong>What it reads:</strong> the title, date, time and attendees
							of events on your main calendar, for the week you're looking at and
							a day either side.
						</li>
						<li>
							<strong>How it's used:</strong> to list your events, fill in an
							invoice, and suggest a client when an attendee's email matches one
							of yours.
						</li>
						<li>
							<strong>What's kept:</strong> events are loaded each time you open
							the page and aren't saved. If you create an invoice from an event,
							the details you save on that invoice are kept, such as the title,
							date and length.
						</li>
						<li>
							<strong>Who handles it:</strong> Clerk stores the access Google
							grants. The app's server, hosted by Vercel, uses it to fetch your
							events. Convex stores any invoice you save. Event details aren't
							sent to PostHog.
						</li>
					</ul>
					<p>
						Calendar data isn't sold, used for advertising or used to train AI
						models. Nobody reads it unless you ask for help with it, or it's
						needed for security or by law.
					</p>
					<p>
						Pare Invoice's use and transfer of information received from Google
						APIs follows the{" "}
						<PolicyLink href="https://developers.google.com/terms/api-services-user-data-policy">
							Google API Services User Data Policy
						</PolicyLink>
						, including the Limited Use requirements.
					</p>
					<p>
						You can remove the app's access at any time in your{" "}
						<PolicyLink href="https://myaccount.google.com/connections">
							Google Account
						</PolicyLink>
						. Invoices you've already created stay in the app.
					</p>
				</PolicySection>

				<PolicySection title="Analytics and session recordings">
					<p>
						PostHog is used to see how the app is used and to find errors. It
						receives:
					</p>
					<ul className="list-disc space-y-2 pl-5">
						<li>your name, email address and account ID</li>
						<li>pages you visit, things you click, and device details</li>
						<li>
							some invoice details, such as invoice numbers, statuses and totals
						</li>
						<li>
							recordings of your screen while you use the app. These can show
							client names, contact details and invoice totals. What you type
							into forms, invoice previews and calendar events are hidden.
						</li>
					</ul>
				</PolicySection>

				<PolicySection title="Who else handles your data">
					<ul className="list-disc space-y-2 pl-5">
						<li>
							<strong>Clerk</strong> handles sign-in.
						</li>
						<li>
							<strong>Convex</strong> stores your records, receipts and logo.
						</li>
						<li>
							<strong>Vercel</strong> hosts the app.
						</li>
						<li>
							<strong>PostHog</strong> provides analytics.
						</li>
						<li>
							<strong>Google</strong> provides sign-in, Calendar and fonts.
						</li>
						<li>
							<strong>jsDelivr</strong> provides fonts for PDFs.
						</li>
					</ul>
					<p>
						Like any website, these services can see your IP address when your
						browser connects to them. Your data may be processed outside your
						country, including in the United States. It isn't sold.
					</p>
				</PolicySection>

				<PolicySection title="Cookies">
					<p>
						Cookies and browser storage keep you signed in, remember your theme
						and menu settings, and let PostHog recognise your browser.
					</p>
				</PolicySection>

				<PolicySection title="Keeping and deleting your data">
					<p>
						Your data is kept until you delete it or ask for it to be deleted.
						You can delete clients and invoices in the app, but receipt images
						and saved line item suggestions can remain afterwards. Deleting your
						login doesn't delete your records either.
					</p>
					<p>
						To have everything removed, or to get a copy of your data or correct
						it, email <ContactLink />.
					</p>
					<p>
						Receipts and logos open through long, private links. Anyone you give
						one of those links to can open the file.
					</p>
				</PolicySection>

				<PolicySection title="Changes to this policy">
					<p>
						Changes will be posted here with a new date. If the app starts using
						Google data in a new way, you'll be asked to agree first.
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
		<section className="mt-10 space-y-4 leading-relaxed">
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

function ContactLink() {
	return (
		<PolicyLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</PolicyLink>
	);
}
