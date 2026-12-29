import { Button } from "@/components/ui/button";
import { createFileRoute, Navigate, Link } from "@tanstack/react-router";
import { useAuth } from "@clerk/clerk-react";
import { MotionConfig, motion } from "motion/react";
import { InvoiceRow, type InvoiceRowData } from "@/components/invoice-row";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/")({
	ssr: true,
	component: Home,
});

const year = new Date().getFullYear();

const SAMPLE_INVOICES: InvoiceRowData[] = [
	{
		clientName: "Harbour Lights Festival",
		invoiceNumber: "INV-0024",
		status: "sent",
		total: 1280,
		issueDate: new Date(year, 5, 14).getTime(),
		dueDate: new Date(year, 5, 28).getTime(),
	},
	{
		clientName: "Studio Nine Dance",
		invoiceNumber: "INV-0023",
		status: "paid",
		total: 450,
		issueDate: new Date(year, 5, 7).getTime(),
		dueDate: new Date(year, 5, 21).getTime(),
	},
	{
		clientName: "Northside Productions",
		invoiceNumber: "INV-0022",
		status: "overdue",
		total: 860.5,
		issueDate: new Date(year, 4, 17).getTime(),
		dueDate: new Date(year, 4, 31).getTime(),
	},
	{
		clientName: "Maya Tan",
		invoiceNumber: "INV-0021",
		status: "draft",
		total: 180,
		issueDate: new Date(year, 4, 10).getTime(),
		dueDate: new Date(year, 4, 24).getTime(),
	},
];

const FEATURES = [
	{
		title: "Invoice creation",
		desc: "Line items, taxes, and notes in clean, professional documents. Everything you need to get paid, nothing you don't.",
	},
	{
		title: "Expense reimbursements",
		desc: "The first version didn't have this. I built it because I needed it before I could send an invoice. Attach receipts and roll claims into your total.",
	},
	{
		title: "Client management",
		desc: "Keep client details and invoice history in one place. From production companies to students, whoever you bill.",
	},
	{
		title: "Payment tracking",
		desc: "See what's outstanding and what's been paid. Simple status tracking without dashboard overload.",
	},
];

function Home() {
	const { isSignedIn } = useAuth();

	if (isSignedIn) {
		return <Navigate to="/dashboard" replace />;
	}

	return (
		<div className="min-h-screen">
			<header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
				<Logo />
				<div className="flex items-center gap-1 sm:gap-2">
					<Button variant="ghost" size="sm" asChild>
						<Link to="/sign-in">Sign in</Link>
					</Button>
					<Button size="sm" className="hidden sm:inline-flex" asChild>
						<Link to="/sign-up">Register</Link>
					</Button>
				</div>
			</header>

			<main className="mx-auto max-w-6xl px-5 sm:px-8">
				<section className="grid grid-cols-1 items-center gap-12 py-14 lg:grid-cols-2 lg:gap-16 lg:py-24">
					<div>
						<h1 className="text-5xl font-bold leading-[1.02] tracking-[-0.035em] text-balance sm:text-6xl">
							Lightweight invoicing for your side gig
						</h1>
						<p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
							I freelance as a live sound engineer on weekends and needed a
							simple way to send and manage invoices. I couldn't find anything I
							liked, so I built a tool without the bloat or the subscription.
						</p>
						<div className="mt-8 flex flex-wrap items-center gap-2">
							<Button size="lg" asChild>
								<Link to="/sign-up">Get started free</Link>
							</Button>
							<Button
								variant="ghost"
								size="lg"
								className="hidden sm:inline-flex"
								asChild
							>
								<Link to="/sign-in">Already have an account?</Link>
							</Button>
						</div>
					</div>

					<MotionConfig reducedMotion="user">
						<motion.ul
							aria-label="Example invoices"
							className="rounded-3xl bg-card px-4 py-3 sm:px-6"
							initial="hidden"
							animate="visible"
							transition={{ staggerChildren: 0.07, delayChildren: 0.1 }}
						>
							{SAMPLE_INVOICES.map((invoice) => (
								<motion.li
									key={invoice.invoiceNumber}
									variants={{
										hidden: { opacity: 0, y: 12 },
										visible: { opacity: 1, y: 0 },
									}}
									transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
								>
									<InvoiceRow invoice={invoice} />
								</motion.li>
							))}
						</motion.ul>
					</MotionConfig>
				</section>

				<section className="grid grid-cols-1 gap-8 border-t py-14 lg:grid-cols-2 lg:gap-16 lg:py-20">
					<div>
						<h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
							Features I actually needed
						</h2>
						<p className="mt-4 max-w-md leading-relaxed text-muted-foreground">
							I use this every week, which keeps me shipping things that matter.
							What started as a tool for my audio work now helps dance
							instructors, production crews, and anyone who invoices
							occasionally.
						</p>
					</div>
					<ul className="divide-y">
						{FEATURES.map((item) => (
							<li key={item.title} className="py-5 first:pt-0 last:pb-0">
								<h3 className="font-semibold">{item.title}</h3>
								<p className="mt-1 leading-relaxed text-muted-foreground">
									{item.desc}
								</p>
							</li>
						))}
					</ul>
				</section>

				<section className="grid grid-cols-1 gap-8 border-t py-14 lg:grid-cols-2 lg:gap-16 lg:py-20">
					<h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
						Simple. Free.
					</h2>
					<div>
						<p className="flex items-baseline gap-2">
							<span className="font-number text-6xl font-bold tracking-tight">
								$0
							</span>
							<span className="text-muted-foreground">/month</span>
						</p>
						<p className="mt-4 max-w-md leading-relaxed text-muted-foreground">
							I didn't want to pay for invoicing software I'd only use once in a
							while. Full access to every feature, with no limits and no
							catches. Free while in beta.
						</p>
						<Button size="lg" className="mt-6" asChild>
							<Link to="/sign-up">Start now</Link>
						</Button>
					</div>
				</section>
			</main>

			<footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-8 text-sm text-muted-foreground sm:px-8">
				<span>&copy; 2026 Pare Invoice</span>
				<Link to="/privacy" className="underline underline-offset-4">
					Privacy policy
				</Link>
				<span>Built because I needed it</span>
			</footer>
		</div>
	);
}
